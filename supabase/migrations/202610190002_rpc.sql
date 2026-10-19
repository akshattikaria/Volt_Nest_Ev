create or replace function public.expire_slot_holds() returns void language plpgsql security definer set search_path=public,pg_temp as $$
begin
 with expired as (update bookings b set status='expired' from slot_holds h where h.booking_id=b.id and b.status='held' and h.expires_at<=now() returning b.id)
 insert into booking_state_history(booking_id,event) select id,'Unpaid slot hold expired' from expired;
end;$$;
create or replace function public.listing_json(l public.charger_listings) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('id',l.id,'hostId',l.host_id,'name',l.name,'city',l.city,'area',l.area,'lat',l.public_lat,'lng',l.public_lng,'connector',c.connector_type,'power',c.power_kw,'current',c.current_type,'vehicles',to_jsonb(c.vehicle_categories),'price',l.slot_price_paise,'duration',l.slot_minutes,'opens',a.opens_minute/60,'closes',a.closes_minute/60,'description',l.description,'access',l.access_conditions,'amenities',to_jsonb(l.amenities),'image',l.image_url,'status',l.status,'available',l.available,'manualApproval',l.manual_approval,'residential',l.residential,'hostName',p.display_name,'createdAt',l.created_at)
 from connectors c join availability_schedules a on a.listing_id=c.listing_id and a.day_of_week=0 join profiles p on p.id=l.host_id where c.listing_id=l.id
$$;
create or replace function public.booking_json(b public.bookings) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('id',b.id,'reference',b.reference,'driverId',b.driver_id,'listingId',b.listing_id,'start',b.starts_at,'end',b.ends_at,'status',b.status,'paymentStatus',b.payment_status,'sessionStatus',s.status,'total',b.total_paise,'deposit',b.deposit_paise,'commission',b.commission_paise,'depositPercent',b.deposit_percent,'commissionPercent',b.commission_percent,'freeCancellationHours',b.free_cancellation_hours,'graceMinutes',b.grace_minutes,'retainLateDeposit',b.retain_late_deposit,'holdUntil',h.expires_at,'checkInCode',case when b.driver_id=auth.uid() then b.check_in_code else '' end,'createdAt',b.created_at)
 from charging_sessions s join slot_holds h on h.booking_id=s.booking_id where s.booking_id=b.id
$$;
create or replace function public.marketplace_snapshot() returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare result jsonb;begin
 perform expire_slot_holds();
 select jsonb_build_object(
 'stats',case when is_admin() then jsonb_build_object('users',(select count(*) from profiles),'hosts',(select count(*) from host_profiles)) else null end,
 'listings',coalesce((select jsonb_agg(listing_json(l) order by created_at) from charger_listings l where l.status='approved' or l.host_id=auth.uid() or is_admin() or exists(select 1 from bookings b where b.listing_id=l.id and b.driver_id=auth.uid())),'[]'::jsonb),
 'bookings',coalesce((select jsonb_agg(booking_json(b) order by created_at desc) from bookings b where can_read_booking(b.id)),'[]'::jsonb),
 'payments',coalesce((select jsonb_agg(jsonb_build_object('id',p.id,'bookingId',p.booking_id,'kind',p.kind,'amount',p.amount_paise,'status',p.status,'idempotencyKey',p.idempotency_key,'createdAt',p.created_at)) from payment_records p where can_read_booking(p.booking_id)),'[]'::jsonb),
 'ledger',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'bookingId',e.booking_id,'kind',e.kind,'amount',e.amount_paise,'createdAt',e.created_at)) from transaction_ledger e where can_read_booking(e.booking_id)),'[]'::jsonb),
 'history',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'bookingId',h.booking_id,'actorId',h.actor_id,'event',h.event,'createdAt',h.created_at) order by h.created_at) from booking_state_history h where can_read_booking(h.booking_id)),'[]'::jsonb),
 'waitlist',coalesce((select jsonb_agg(jsonb_build_object('id',w.id,'email',w.email,'city',w.city,'interest',w.interest,'vehicle',w.vehicle,'createdAt',w.created_at)) from waitlist w where is_admin()),'[]'::jsonb)) into result;return result;
end;$$;
create or replace function public.listing_availability(listing_id uuid) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin perform expire_slot_holds();return coalesce((select jsonb_agg(jsonb_build_object('start',b.starts_at,'end',b.ends_at,'status',b.status,'holdUntil',h.expires_at)) from bookings b join slot_holds h on h.booking_id=b.id join charger_listings l on l.id=b.listing_id where b.listing_id=$1 and l.status='approved' and b.status in ('held','pending_approval','confirmed','disputed')),'[]'::jsonb);end;$$;
create or replace function public.marketplace_action(action_name text,payload jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 u uuid:=auth.uid();cfg marketplace_settings; l charger_listings; b bookings; p payment_records; prev payment_records; sess charging_sessions; sched availability_schedules;
 lid uuid; bid uuid; start_time timestamptz; local_start timestamp; local_end timestamp; paid integer; refund integer; expected integer; key_value text; outcome text; amount integer; d integer; minute_of_day integer;
 host_actor boolean; valid boolean; email_value text; rate_count integer; rate_key text;
begin
 perform expire_slot_holds();select * into cfg from marketplace_settings where id=true;
 if action_name='waitlist' then
 email_value:=lower(trim(payload->>'email'));if coalesce((payload->>'consent')::boolean,false)=false or coalesce(payload->>'website','')<>'' or email_value is null then raise exception 'Consent and a valid email are required';end if;
 -- RPC callable by anon: a global hourly cap is an abuse backstop. Add edge CAPTCHA before public acquisition.
 rate_key:='global:'||to_char(date_trunc('hour',now()),'YYYYMMDDHH24');
 insert into waitlist_rate_limits(key_hash,window_start,attempts) values(rate_key,date_trunc('hour',now()),1) on conflict(key_hash) do update set attempts=waitlist_rate_limits.attempts+1 returning attempts into rate_count;
 if rate_count>100 then raise exception 'Waitlist is busy. Please try again later';end if;
 insert into waitlist(email,city,interest,vehicle) values(email_value,trim(payload->>'city'),payload->>'interest',payload->>'vehicle') on conflict(email) do nothing;
 return jsonb_build_object('message','You’re on the list. We’ll be in touch.');
 end if;
 if u is null then raise exception 'Sign in first' using errcode='42501';end if;
 if action_name in ('create_listing','edit_listing') then
 if coalesce((payload->>'authorized')::boolean,false)=false then raise exception 'Facility authorization is required';end if;
 if (payload->>'duration')::integer%30<>0 or (payload->>'closes')::integer<=(payload->>'opens')::integer or ((payload->>'closes')::integer-(payload->>'opens')::integer)*60<(payload->>'duration')::integer then raise exception 'Invalid operating schedule';end if;
 insert into host_profiles(user_id,operator_name) select u,display_name from profiles where id=u on conflict(user_id) do nothing;
 if action_name='edit_listing' then lid:=(payload->>'id')::uuid;select * into l from charger_listings where id=lid for update;if not found or l.host_id<>u then raise exception 'Only the owner can edit this listing' using errcode='42501';end if;else lid:=gen_random_uuid();end if;
 insert into charger_listings(id,host_id,name,city,area,public_lat,public_lng,residential,description,access_conditions,amenities,image_url,manual_approval,slot_minutes,slot_price_paise)
 values(lid,u,payload->>'name',payload->>'city',payload->>'area',case when (payload->>'residential')::boolean then round((payload->>'lat')::numeric,2) else (payload->>'lat')::numeric end,case when (payload->>'residential')::boolean then round((payload->>'lng')::numeric,2) else (payload->>'lng')::numeric end,(payload->>'residential')::boolean,payload->>'description',payload->>'access',array(select jsonb_array_elements_text(payload->'amenities')),payload->>'image',(payload->>'manualApproval')::boolean,(payload->>'duration')::integer,(payload->>'price')::integer)
 on conflict(id) do update set name=excluded.name,city=excluded.city,area=excluded.area,public_lat=excluded.public_lat,public_lng=excluded.public_lng,residential=excluded.residential,description=excluded.description,access_conditions=excluded.access_conditions,amenities=excluded.amenities,image_url=excluded.image_url,manual_approval=excluded.manual_approval,slot_minutes=excluded.slot_minutes,slot_price_paise=excluded.slot_price_paise,status='pending';
 insert into connectors(listing_id,connector_type,current_type,power_kw,vehicle_categories) values(lid,payload->>'connector',payload->>'current',(payload->>'power')::numeric,array(select jsonb_array_elements_text(payload->'vehicles'))) on conflict(listing_id) do update set connector_type=excluded.connector_type,current_type=excluded.current_type,power_kw=excluded.power_kw,vehicle_categories=excluded.vehicle_categories;
 for d in 0..6 loop insert into availability_schedules(listing_id,day_of_week,opens_minute,closes_minute) values(lid,d,(payload->>'opens')::integer*60,(payload->>'closes')::integer*60) on conflict(listing_id,day_of_week) do update set opens_minute=excluded.opens_minute,closes_minute=excluded.closes_minute;end loop;
 select * into l from charger_listings where id=lid;return listing_json(l);
 end if;
 if action_name in ('moderate','toggle_listing') then
 select * into l from charger_listings where id=(payload->>'id')::uuid for update;if not found then raise exception 'Charger not found';end if;
 if action_name='moderate' then
 if not is_admin() then raise exception 'Administrator access required' using errcode='42501';end if;
 if payload->>'status' not in ('approved','rejected','disabled') then raise exception 'Invalid moderation status';end if;
 update charger_listings set status=payload->>'status' where id=l.id returning * into l;
 insert into listing_moderation(listing_id,admin_id,status) values(l.id,u,l.status);insert into admin_audit_events(actor_id,event,entity_id) values(u,'listing '||l.status,l.id);
 else if l.host_id<>u then raise exception 'Only the listing owner may pause it' using errcode='42501';end if;update charger_listings set available=not available where id=l.id returning * into l;end if;
 return listing_json(l);
 end if;
 if action_name='hold' then
 if cfg.prelaunch then raise exception 'Prelaunch: booking creation is disabled. Explore the local demo.';end if;
 select * into l from charger_listings where id=(payload->>'listingId')::uuid for update;
 if not found or l.status<>'approved' or not l.available then raise exception 'This charger is not bookable';end if;
 start_time:=(payload->>'start')::timestamptz;if start_time<=now() or start_time>now()+interval '90 days' then raise exception 'Choose a future slot within 90 days';end if;
 local_start:=start_time at time zone 'Asia/Kolkata';local_end:=(start_time+make_interval(mins=>l.slot_minutes)) at time zone 'Asia/Kolkata';minute_of_day:=extract(hour from local_start)::integer*60+extract(minute from local_start)::integer;
 select * into sched from availability_schedules where listing_id=l.id and day_of_week=extract(dow from local_start)::integer;
 if not found or date_trunc('minute',local_start)<>local_start or minute_of_day<sched.opens_minute or minute_of_day+l.slot_minutes>sched.closes_minute or (minute_of_day-sched.opens_minute)%l.slot_minutes<>0 then raise exception 'Time is outside the charger schedule';end if;
 if (select count(*) from bookings where driver_id=u and status='held')>=3 then raise exception 'Finish an existing checkout first';end if;
 insert into bookings(driver_id,listing_id,starts_at,ends_at,total_paise,deposit_paise,commission_paise,deposit_percent,commission_percent,free_cancellation_hours,grace_minutes,retain_late_deposit)
 values(u,l.id,start_time,start_time+make_interval(mins=>l.slot_minutes),l.slot_price_paise,round(l.slot_price_paise::numeric*cfg.deposit_percent/100)::integer,round(l.slot_price_paise::numeric*cfg.commission_percent/100)::integer,cfg.deposit_percent,cfg.commission_percent,cfg.free_cancellation_hours,cfg.grace_minutes,cfg.retain_late_deposit) returning * into b;
 insert into slot_holds(booking_id,expires_at) values(b.id,now()+make_interval(mins=>cfg.hold_minutes));insert into charging_sessions(booking_id) values(b.id);insert into booking_state_history(booking_id,actor_id,event) values(b.id,u,'Slot temporarily held');return booking_json(b);
 end if;
 select * into b from bookings where id=(payload->>'bookingId')::uuid for update;if not found then raise exception 'Booking not found';end if;
 select * into l from charger_listings where id=b.listing_id;host_actor:=l.host_id=u;select * into sess from charging_sessions where booking_id=b.id for update;
 if action_name='pay' then
 if b.driver_id<>u then raise exception 'Only the driver can pay' using errcode='42501';end if;
 key_value:=payload->>'idempotencyKey';if key_value is null or length(key_value) not between 8 and 100 then raise exception 'Idempotency key required';end if;
 select * into prev from payment_records where idempotency_key=key_value;
 if found then if prev.booking_id<>b.id or prev.kind<>payload->>'kind' then raise exception 'Payment key already belongs to another request';end if;return jsonb_build_object('booking',booking_json(b),'payment',jsonb_build_object('id',prev.id,'status',prev.status),'duplicate',true);end if;
 if payload->>'kind'='deposit' and b.status='held' and b.payment_status='unpaid' then amount:=b.deposit_paise;
 elsif payload->>'kind'='balance' and b.status='confirmed' and b.payment_status='deposit_paid' then amount:=b.total_paise-b.deposit_paise;
 else raise exception 'Invalid payment stage or booking state';end if;
 outcome:=payload->>'outcome';if outcome is null or outcome not in ('success','failed','cancelled') then raise exception 'Invalid simulated payment outcome';end if;
 insert into payment_records(booking_id,kind,amount_paise,status,idempotency_key) values(b.id,payload->>'kind',amount,case when outcome='success' then 'succeeded' else outcome end,key_value) returning * into p;
 if p.status='succeeded' then
 if p.kind='deposit' then update bookings set payment_status=case when deposit_paise=total_paise then 'paid' else 'deposit_paid' end,status=case when l.manual_approval then 'pending_approval' else 'confirmed' end where id=b.id returning * into b;else update bookings set payment_status='paid' where id=b.id returning * into b;end if;
 insert into transaction_ledger(booking_id,payment_id,kind,amount_paise) values(b.id,p.id,p.kind,p.amount_paise);
 end if;
 insert into booking_state_history(booking_id,actor_id,event) values(b.id,u,'Simulated '||p.kind||' payment '||p.status);return jsonb_build_object('booking',booking_json(b),'payment',jsonb_build_object('id',p.id,'status',p.status),'duplicate',false);
 end if;
 if action_name in ('cancel','host_failure','reject','no_show') then
 if action_name='cancel' then if b.driver_id<>u then raise exception 'Only the driver can cancel' using errcode='42501';end if;elsif not host_actor then raise exception 'Only the host can do this' using errcode='42501';end if;
 if b.status not in ('held','pending_approval','confirmed') or sess.status<>'not_started' then raise exception 'This reservation cannot be cancelled now';end if;
 if action_name='reject' and b.status<>'pending_approval' then raise exception 'Only pending requests may be rejected';end if;
 if action_name='no_show' and (b.status<>'confirmed' or now()<b.starts_at+make_interval(mins=>b.grace_minutes)) then raise exception 'The grace period has not elapsed';end if;
 paid:=case b.payment_status when 'paid' then b.total_paise when 'deposit_paid' then b.deposit_paise else 0 end;
 refund:=case when action_name in ('host_failure','reject') or not b.retain_late_deposit or (action_name<>'no_show' and now()<=b.starts_at-make_interval(hours=>b.free_cancellation_hours)) then paid else greatest(0,paid-b.deposit_paise) end;
 if refund>0 then insert into refunds(booking_id,amount_paise,reason) values(b.id,refund,action_name);insert into transaction_ledger(booking_id,kind,amount_paise) values(b.id,'refund',-refund);end if;
 update bookings set status=case action_name when 'reject' then 'rejected' when 'no_show' then 'no_show' else 'cancelled' end,payment_status=case when refund>0 and refund=paid then 'refunded' else payment_status end where id=b.id returning * into b;
 elsif action_name='accept' then
 if not host_actor then raise exception 'Only the host can accept' using errcode='42501';end if;if b.status<>'pending_approval' or b.payment_status not in ('deposit_paid','paid') then raise exception 'No pending request';end if;update bookings set status='confirmed' where id=b.id returning * into b;
 elsif action_name='check_in' then
 if not host_actor then raise exception 'Only the host can check in' using errcode='42501';end if;
 if b.status<>'confirmed' or b.payment_status<>'paid' or sess.status<>'not_started' or coalesce(payload->>'code','')<>b.check_in_code then raise exception 'Confirmed full payment and a valid code are required';end if;
 if now()<b.starts_at-make_interval(mins=>b.grace_minutes) or now()>b.ends_at then raise exception 'Check in during the reserved time';end if;
 update charging_sessions set status='checked_in',checked_in_at=now() where booking_id=b.id;
 elsif action_name='start_session' then
 if not host_actor then raise exception 'Only the host can start a session' using errcode='42501';end if;if b.status<>'confirmed' or sess.status<>'checked_in' then raise exception 'Check in first';end if;update charging_sessions set status='charging',started_at=now() where booking_id=b.id;
 elsif action_name='complete' then
 if not host_actor then raise exception 'Only the host can complete a session' using errcode='42501';end if;if b.status<>'confirmed' or sess.status<>'charging' then raise exception 'An active charging session is required';end if;
 update bookings set status='completed' where id=b.id returning * into b;update charging_sessions set status='completed',completed_at=now() where booking_id=b.id;
 insert into host_earnings(booking_id,host_id,gross_paise,commission_paise,net_paise) values(b.id,l.host_id,b.total_paise,b.commission_paise,b.total_paise-b.commission_paise);
 if b.total_paise>b.commission_paise then insert into transaction_ledger(booking_id,kind,amount_paise) values(b.id,'host_earning',b.total_paise-b.commission_paise);end if;
 if b.commission_paise>0 then insert into transaction_ledger(booking_id,kind,amount_paise) values(b.id,'commission',b.commission_paise);end if;
 elsif action_name='dispute' then
 if b.driver_id<>u then raise exception 'Only the driver can flag a dispute' using errcode='42501';end if;if b.status not in ('confirmed','completed') then raise exception 'This booking cannot be disputed';end if;update bookings set status='disputed' where id=b.id returning * into b;
 else raise exception 'Unknown action';end if;
 insert into booking_state_history(booking_id,actor_id,event) values(b.id,u,action_name||': '||b.status);return booking_json(b);
exception when exclusion_violation then raise exception 'Someone just reserved this slot. Choose another time.' using errcode='23P01';
end;$$;
revoke execute on all functions in schema public from public,anon,authenticated;
grant execute on function public.is_admin(),public.owns_listing(uuid),public.can_read_booking(uuid),public.has_driver_booking(uuid),public.marketplace_snapshot(),public.listing_availability(uuid),public.marketplace_action(text,jsonb) to anon,authenticated;
