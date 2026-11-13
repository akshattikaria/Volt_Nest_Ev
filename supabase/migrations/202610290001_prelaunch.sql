-- VoltNest v2: additive prelaunch data model. No production sample data.
-- Existing bookings retain their immutable historical prices and policy snapshots.
alter table public.marketplace_settings alter column commission_percent set default 0;
update public.marketplace_settings set commission_percent=0,prelaunch=true where id=true;
alter table public.profiles add column city text not null default '' check(length(city)<=80);
alter table public.profiles add column interest text not null default 'both' check(interest in ('driver','host','both'));
alter table public.profiles add column vehicle text not null default 'none' check(vehicle in ('car','two-wheeler','both','none'));
alter table public.profiles add column updated_at timestamptz not null default now();

-- Every existing policy/RPC using is_admin now requires a step-up authenticated session.
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select coalesce((select is_admin from profiles where id=auth.uid()),false) and coalesce(auth.jwt()->>'aal','')='aal2'
$$;
create function public.is_admin_strong() returns boolean language sql stable security definer set search_path=public,pg_temp as $$select public.is_admin()$$;

create table public.host_applications (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references public.profiles(id) on delete cascade,
 listing_id uuid unique references public.charger_listings(id) on delete set null,
 status text not null default 'draft' check(status in ('draft','submitted','changes_requested','approved','rejected')),
 details jsonb not null default '{}' check(jsonb_typeof(details)='object' and octet_length(details::text)<=65536),
 review_reason text not null default '' check(length(review_reason)<=1500),
 revision integer not null default 1 check(revision>0),
 submitted_at timestamptz,created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create index host_applications_owner on public.host_applications(owner_id,updated_at desc);
create index host_applications_review on public.host_applications(status,updated_at desc,id);
create table public.application_reviews (
 id uuid primary key default gen_random_uuid(),application_id uuid not null references public.host_applications(id) on delete cascade,
 actor_id uuid references public.profiles(id) on delete set null,
 status text not null check(status in ('draft','submitted','changes_requested','approved','rejected')),
 reason text not null default '' check(length(reason)<=1500),revision integer not null,created_at timestamptz not null default now()
);
create index application_reviews_parent on public.application_reviews(application_id,created_at);
create table public.saved_chargers (
 user_id uuid not null references public.profiles(id) on delete cascade,
 listing_id uuid not null references public.charger_listings(id) on delete cascade,
 created_at timestamptz not null default now(),primary key(user_id,listing_id)
);
create table public.privacy_requests (
 id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles(id) on delete cascade,
 kind text not null check(kind in ('export','deletion')),
 status text not null default 'pending' check(status in ('pending','fulfilled','rejected','cancelled')),
 reason text not null default '' check(length(reason)<=1500),resolution text not null default '' check(length(resolution)<=1500),
 created_at timestamptz not null default now(),resolved_at timestamptz
);
create unique index privacy_request_active on public.privacy_requests(user_id,kind) where status='pending';
create index privacy_request_queue on public.privacy_requests(status,created_at);
alter table public.host_applications enable row level security;
alter table public.application_reviews enable row level security;
alter table public.saved_chargers enable row level security;
alter table public.privacy_requests enable row level security;
create policy application_read on public.host_applications for select to authenticated using(owner_id=auth.uid() or public.is_admin());
create policy application_review_read on public.application_reviews for select to authenticated using(exists(select 1 from public.host_applications a where a.id=application_id and (a.owner_id=auth.uid() or public.is_admin())));
create policy saved_read on public.saved_chargers for select to authenticated using(user_id=auth.uid());
create policy privacy_read on public.privacy_requests for select to authenticated using(user_id=auth.uid() or public.is_admin());
revoke all on public.host_applications,public.application_reviews,public.saved_chargers,public.privacy_requests from anon,authenticated;
grant select on public.host_applications,public.application_reviews,public.saved_chargers,public.privacy_requests to authenticated;

-- Application uploads are sanitized by a trusted server before storage. An owner cannot
-- bypass the image sanitizer by uploading bytes through the public Storage API.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
 values('charger-drafts','charger-drafts',false,5242880,array['image/webp']) on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=array['image/webp'];
drop policy if exists own_charger_photo_insert on storage.objects;
create function public.can_read_application_photo(photo_key text) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select (auth.uid() is not null and split_part(photo_key,'/',1)=auth.uid()::text) or public.is_admin()
 or exists(select 1 from host_applications a join charger_listings l on l.id=a.listing_id
  where a.status='approved' and l.status='approved' and exists(select 1 from jsonb_array_elements(coalesce(a.details->'photos','[]')) p where p->>'key'=photo_key))
$$;
create policy draft_photo_read on storage.objects for select to anon,authenticated using(bucket_id='charger-drafts' and public.can_read_application_photo(name));
-- Only genuinely unreferenced objects may be deleted by an owner. Published assets
-- and application evidence remain available until an explicit retention cleanup.
create policy orphan_draft_photo_delete on storage.objects for delete to authenticated using(bucket_id='charger-drafts' and split_part(name,'/',1)=auth.uid()::text
 and not exists(select 1 from public.host_applications a where a.owner_id=auth.uid() and exists(select 1 from jsonb_array_elements(coalesce(a.details->'photos','[]')) p where p->>'key'=name)));

create function public.validate_application_details(v jsonb,complete boolean default false) returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare k text;n numeric;s jsonb;photo jsonb;d integer;seen integer[]:='{}';begin
 if v is null or jsonb_typeof(v)<>'object' or octet_length(v::text)>65536 then raise exception 'Invalid application details';end if;
 for k in select jsonb_object_keys(v) loop
 if k not in ('name','city','area','lat','lng','connector','power','current','vehicles','price','duration','opens','closes','description','access','amenities','image','manualApproval','residential','authorized','schedules','photos') then raise exception 'Unknown application field: %',k;end if;
 end loop;
 foreach k in array array['name','city','area','description','access'] loop
 if v?k and (jsonb_typeof(v->k)<>'string' or length(v->>k)>(case k when 'description' then 2000 when 'access' then 1000 else 100 end)) then raise exception 'Invalid %',k;end if;
 if complete and length(trim(coalesce(v->>k,'')))<(case k when 'name' then 4 when 'description' then 20 when 'access' then 10 when 'area' then 3 else 2 end) then raise exception 'Complete the % field',k;end if;
 end loop;
 if v?'city' and coalesce(v->>'city','')<>'' and v->>'city' not in ('Mumbai','Pune','Bengaluru','Delhi') then raise exception 'Choose a supported city';end if;
 foreach k in array array['lat','lng','power','price','duration','opens','closes'] loop
 if v?k then
 if jsonb_typeof(v->k)<>'number' then raise exception 'Invalid %',k;end if;n:=(v->>k)::numeric;
 if (k='lat' and n not between 6 and 38) or (k='lng' and n not between 68 and 98) or (k='power' and (n<=0 or n>350)) or (k='price' and (n not between 100 and 1000000 or n<>trunc(n))) or (k='duration' and (n not between 30 and 240 or n%30<>0)) or (k='opens' and (n not between 0 and 23 or n<>trunc(n))) or (k='closes' and (n not between 1 and 24 or n<>trunc(n))) then raise exception 'Invalid %',k;end if;
 elsif complete and k in ('lat','lng','power','price','duration') then raise exception 'Complete the % field',k;end if;
 end loop;
 if v?'connector' and v->>'connector' not in ('Type 2','CCS2','LECCS') then raise exception 'Invalid connector';end if;
 if v?'current' and v->>'current' not in ('AC','DC') then raise exception 'Invalid current type';end if;
 if complete and (not v?'connector' or not v?'current' or (v->>'connector'='Type 2')<>(v->>'current'='AC')) then raise exception 'Choose a compatible connector and AC/DC type';end if;
 if v?'vehicles' then
 if jsonb_typeof(v->'vehicles')<>'array' or jsonb_array_length(v->'vehicles')>2 or exists(select 1 from jsonb_array_elements_text(v->'vehicles') x where x not in ('car','two-wheeler')) then raise exception 'Invalid vehicle categories';end if;
 end if;
 if complete and (not v?'vehicles' or jsonb_array_length(v->'vehicles')<1 or (v->>'connector'='LECCS' and v->'vehicles'?'car')) then raise exception 'Choose compatible vehicle categories';end if;
 foreach k in array array['manualApproval','residential','authorized'] loop
 if v?k and jsonb_typeof(v->k)<>'boolean' then raise exception 'Invalid %',k;end if;end loop;
 if complete and coalesce((v->>'authorized')::boolean,false)=false then raise exception 'Facility authorization is required';end if;
 if v?'amenities' and (jsonb_typeof(v->'amenities')<>'array' or jsonb_array_length(v->'amenities')>10 or exists(select 1 from jsonb_array_elements_text(v->'amenities') x where length(x)>40)) then raise exception 'Invalid amenities';end if;
 if v?'photos' then
 if jsonb_typeof(v->'photos')<>'array' or jsonb_array_length(v->'photos')>6 then raise exception 'Use up to six photos';end if;
 for photo in select * from jsonb_array_elements(v->'photos') loop
 if jsonb_typeof(photo)<>'object' or (photo->>'key') is null or photo->>'key' !~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$' then raise exception 'Invalid photo key';end if;
 end loop;end if;
 if complete and (not v?'photos' or jsonb_array_length(v->'photos')<1) then raise exception 'Add at least one charger photo';end if;
 if v?'schedules' then
 if jsonb_typeof(v->'schedules')<>'array' or jsonb_array_length(v->'schedules')>7 then raise exception 'Invalid weekly schedule';end if;
 for s in select * from jsonb_array_elements(v->'schedules') loop
 if jsonb_typeof(s)<>'object' or jsonb_typeof(s->'day')<>'number' or jsonb_typeof(s->'opens')<>'number' or jsonb_typeof(s->'closes')<>'number' then raise exception 'Invalid weekly schedule';end if;
 d:=(s->>'day')::integer;
 if d not between 0 and 6 or d=any(seen) or (s->>'day')::numeric<>d or (s->>'opens')::numeric<>trunc((s->>'opens')::numeric) or (s->>'closes')::numeric<>trunc((s->>'closes')::numeric) or (s->>'opens')::integer not between 0 and 1439 or (s->>'closes')::integer not between 1 and 1440 or (s->>'closes')::integer<=(s->>'opens')::integer then raise exception 'Invalid weekly schedule';end if;
 if complete and (s->>'closes')::integer-(s->>'opens')::integer<(v->>'duration')::integer then raise exception 'Each open day must fit a full charging slot';end if;
 seen:=array_append(seen,d);end loop;end if;
 if complete and (not v?'schedules' or jsonb_array_length(v->'schedules')<1) then raise exception 'Add at least one open day';end if;
end;$$;

create function public.application_json(a public.host_applications) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('id',a.id,'ownerId',a.owner_id,'listingId',a.listing_id,'status',a.status,'details',a.details,'reviewReason',a.review_reason,'revision',a.revision,'createdAt',a.created_at,'updatedAt',a.updated_at,'submittedAt',a.submitted_at)
$$;
-- Do not require Sunday opening: a real host may offer charging only on weekdays.
create or replace function public.listing_json(l public.charger_listings) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('id',l.id,'hostId',l.host_id,'name',l.name,'city',l.city,'area',l.area,'lat',l.public_lat,'lng',l.public_lng,'connector',c.connector_type,'power',c.power_kw,'current',c.current_type,'vehicles',to_jsonb(c.vehicle_categories),'price',l.slot_price_paise,'duration',l.slot_minutes,'opens',a.opens_minute/60,'closes',a.closes_minute/60,'description',l.description,'access',l.access_conditions,'amenities',to_jsonb(l.amenities),'image',l.image_url,'status',l.status,'available',l.available,'manualApproval',l.manual_approval,'residential',l.residential,'hostName',p.display_name,'createdAt',l.created_at,
 'photoKeys',coalesce((select jsonb_agg(ph->>'key') from host_applications h cross join lateral jsonb_array_elements(coalesce(h.details->'photos','[]')) ph where h.listing_id=l.id and h.status='approved'),'[]'::jsonb),
 'schedules',coalesce((select jsonb_agg(jsonb_build_object('day',day_of_week,'opens',opens_minute,'closes',closes_minute) order by day_of_week) from availability_schedules where listing_id=l.id),'[]'::jsonb))
 from connectors c join profiles p on p.id=l.host_id join lateral(select opens_minute,closes_minute from availability_schedules where listing_id=l.id order by day_of_week limit 1) a on true where c.listing_id=l.id
$$;

create function public.prelaunch_listings(page_number integer default 1,page_size integer default 20,search_text text default '',city_filter text default '',connector_filter text default '',vehicle_filter text default '',speed_filter text default '',max_price_paise integer default 1000000,available_only boolean default false) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare items jsonb;total integer;ps integer:=least(greatest(page_size,1),100);pn integer:=greatest(page_number,1);begin
 if length(search_text)>100 then raise exception 'Search is too long';end if;
 with matches as(select l.* from charger_listings l join connectors c on c.listing_id=l.id where l.status='approved'
 and (search_text='' or position(lower(search_text) in lower(l.name||' '||l.city||' '||l.area))>0)
 and (city_filter='' or city_filter='All cities' or l.city=city_filter) and (connector_filter='' or c.connector_type=connector_filter)
 and (vehicle_filter='' or vehicle_filter=any(c.vehicle_categories)) and (speed_filter='' or (speed_filter='fast' and c.power_kw>=25) or (speed_filter='ac' and c.power_kw<25))
 and l.slot_price_paise<=max_price_paise and (not available_only or l.available))
 select (select count(*) from matches),coalesce((select jsonb_agg(listing_json(x) order by x.created_at desc,x.id) from(select * from matches order by created_at desc,id limit ps offset (pn-1)*ps)x),'[]') into total,items;
 return jsonb_build_object('listings',items,'pagination',jsonb_build_object('page',pn,'pageSize',ps,'total',total));
end;$$;

create function public.prelaunch_dashboard(page_number integer default 1,page_size integer default 20,search_text text default '',status_filter text default '') returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();ps integer:=least(greatest(page_size,1),100);pn integer:=greatest(page_number,1);strong boolean:=is_admin();apps jsonb;total integer;app_ids uuid[];begin
 if u is null then raise exception 'Sign in first' using errcode='42501';end if;
 if length(search_text)>100 then raise exception 'Search is too long';end if;
 select count(*) into total from host_applications a where (a.owner_id=u or strong) and (status_filter='' or a.status=status_filter) and (search_text='' or position(lower(search_text) in lower(coalesce(a.details->>'name','')||' '||coalesce(a.details->>'city','')))>0);
 select coalesce(jsonb_agg(application_json(a) order by a.updated_at desc,a.id),'[]'),coalesce(array_agg(a.id),'{}') into apps,app_ids from(select * from host_applications a where (a.owner_id=u or strong) and (status_filter='' or a.status=status_filter) and (search_text='' or position(lower(search_text) in lower(coalesce(a.details->>'name','')||' '||coalesce(a.details->>'city','')))>0) order by a.updated_at desc,a.id limit ps offset (pn-1)*ps)a;
 return jsonb_build_object(
 'profile',(select jsonb_build_object('name',display_name,'email',email,'city',city,'interest',interest,'vehicle',vehicle) from profiles where id=u),
 'savedIds',coalesce((select jsonb_agg(listing_id order by created_at desc) from saved_chargers where user_id=u),'[]'),
 'savedListings',coalesce((select jsonb_agg(public.listing_json(l) order by s.created_at desc) from saved_chargers s join charger_listings l on l.id=s.listing_id where s.user_id=u and l.status='approved'),'[]'),
 'applications',apps,
 'reviews',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'applicationId',r.application_id,'listingId',r.application_id,'actorId',r.actor_id,'status',r.status,'reason',r.reason,'revision',r.revision,'createdAt',r.created_at) order by r.created_at desc) from application_reviews r where r.application_id=any(app_ids)),'[]'),
 'privacyRequests',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'userId',x.user_id,'kind',x.kind,'status',x.status,'reason',x.reason,'resolution',x.resolution,'createdAt',x.created_at,'resolvedAt',x.resolved_at) order by x.created_at desc) from(select * from privacy_requests where user_id=u or strong order by created_at desc limit ps offset (pn-1)*ps)x),'[]'),
 'waitlist',case when strong then coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'email',x.email,'city',x.city,'interest',x.interest,'vehicle',x.vehicle,'createdAt',x.created_at) order by x.created_at desc) from(select * from waitlist order by created_at desc limit ps offset (pn-1)*ps)x),'[]') else '[]'::jsonb end,
 'stats',case when strong then jsonb_build_object('users',(select count(*) from profiles),'hosts',(select count(distinct owner_id) from host_applications),'waitlist',(select count(*) from waitlist),'privacyRequests',(select count(*) from privacy_requests where status='pending')) else null end,
 'pagination',jsonb_build_object('page',pn,'pageSize',ps,'total',total));
end;$$;

create function public.prelaunch_action(action_name text,payload jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();a host_applications;v jsonb;photo jsonb;s jsonb;result jsonb;lid uuid;next_status text;reason_value text;kind_value text;pid uuid;begin
 if u is null then raise exception 'Sign in first' using errcode='42501';end if;
 if payload is null or jsonb_typeof(payload)<>'object' or octet_length(payload::text)>70000 then raise exception 'Invalid request';end if;
 if action_name in ('save_application','toggle_saved') then perform pg_advisory_xact_lock(hashtextextended('prelaunch-user:'||u::text,0));end if;
 if action_name='update_profile' then
 if length(trim(coalesce(payload->>'name','')))<2 or length(payload->>'name')>80 or length(coalesce(payload->>'city',''))>80 or coalesce(payload->>'interest','') not in ('driver','host','both') or coalesce(payload->>'vehicle','') not in ('car','two-wheeler','both','none') then raise exception 'Check your profile fields';end if;
 update profiles set display_name=trim(payload->>'name'),city=trim(coalesce(payload->>'city','')),interest=payload->>'interest',vehicle=payload->>'vehicle',updated_at=now() where id=u;
 return jsonb_build_object('message','Profile updated');
 elsif action_name='toggle_saved' then
 lid:=(payload->>'listingId')::uuid;
 if not exists(select 1 from charger_listings where id=lid and status='approved') then raise exception 'Charger not found';end if;
 if exists(select 1 from saved_chargers where user_id=u and listing_id=lid) then delete from saved_chargers where user_id=u and listing_id=lid;return jsonb_build_object('saved',false);end if;
 if (select count(*) from saved_chargers where user_id=u)>=100 then raise exception 'You can save up to 100 chargers';end if;
 insert into saved_chargers(user_id,listing_id) values(u,lid) on conflict do nothing;return jsonb_build_object('saved',true);
 elsif action_name='save_application' then
 v:=payload->'details';perform validate_application_details(v,false);
 if payload->>'id' is not null then
 select * into a from host_applications where id=(payload->>'id')::uuid for update;
 if not found or a.owner_id<>u then raise exception 'Only the owner can edit this application' using errcode='42501';end if;
 if a.status='submitted' then raise exception 'Wait for review before editing a submitted application';end if;
 if payload?'replaceDetails' and jsonb_typeof(payload->'replaceDetails')<>'boolean' then raise exception 'Invalid draft replacement option';end if;
 if not coalesce((payload->>'replaceDetails')::boolean,false) then v:=a.details||v;end if;perform validate_application_details(v,false);
 else
 if (select count(*) from host_applications where owner_id=u)>=10 then raise exception 'You can have up to ten applications';end if;
 end if;
 for photo in select * from jsonb_array_elements(coalesce(v->'photos','[]')) loop
 if split_part(photo->>'key','/',1)<>u::text or not exists(select 1 from storage.objects where bucket_id='charger-drafts' and name=photo->>'key') then raise exception 'Use your own uploaded charger photos' using errcode='42501';end if;end loop;
 if a.id is null then insert into host_applications(owner_id,details) values(u,v) returning * into a;
 else
 update host_applications set details=v,status='draft',revision=revision+1,updated_at=now() where id=a.id returning * into a;
 if a.listing_id is not null then update charger_listings set status='pending',available=false where id=a.listing_id;end if;
 end if;
 return application_json(a);
 elsif action_name='submit_application' then
 select * into a from host_applications where id=(payload->>'id')::uuid for update;
 if not found or a.owner_id<>u then raise exception 'Only the owner can submit this application' using errcode='42501';end if;
 if a.status not in ('draft','changes_requested','rejected') then raise exception 'This application cannot be submitted now';end if;
 perform validate_application_details(a.details,true);
 update host_applications set status='submitted',submitted_at=now(),updated_at=now(),review_reason='' where id=a.id returning * into a;
 insert into application_reviews(application_id,actor_id,status,revision) values(a.id,u,'submitted',a.revision);
 return application_json(a);
 elsif action_name='review_application' then
 if not is_admin() then raise exception 'Administrator MFA required' using errcode='42501';end if;
 select * into a from host_applications where id=(payload->>'id')::uuid for update;
 if not found then raise exception 'Application not found';end if;
 if a.status<>'submitted' then raise exception 'Only submitted applications can be reviewed';end if;
 next_status:=payload->>'status';reason_value:=trim(coalesce(payload->>'reason',''));
 if coalesce(next_status,'') not in ('approved','rejected','changes_requested') or length(reason_value)>1500 or (next_status<>'approved' and length(reason_value)<5) then raise exception 'Choose a review decision and explain requested changes or rejection';end if;
 if next_status='approved' then
 v:=a.details;perform validate_application_details(v,true);lid:=coalesce(a.listing_id,gen_random_uuid());
 insert into host_profiles(user_id,operator_name) select a.owner_id,display_name from profiles where id=a.owner_id on conflict(user_id) do nothing;
 insert into charger_listings(id,host_id,name,city,area,public_lat,public_lng,residential,description,access_conditions,amenities,image_url,manual_approval,slot_minutes,slot_price_paise,status,available)
 values(lid,a.owner_id,v->>'name',v->>'city',v->>'area',case when coalesce((v->>'residential')::boolean,false) then round((v->>'lat')::numeric,2) else (v->>'lat')::numeric end,case when coalesce((v->>'residential')::boolean,false) then round((v->>'lng')::numeric,2) else (v->>'lng')::numeric end,coalesce((v->>'residential')::boolean,false),v->>'description',v->>'access',array(select jsonb_array_elements_text(coalesce(v->'amenities','[]'))),'/images/courtyard.svg',coalesce((v->>'manualApproval')::boolean,false),(v->>'duration')::integer,(v->>'price')::integer,'approved',true)
 on conflict(id) do update set name=excluded.name,city=excluded.city,area=excluded.area,public_lat=excluded.public_lat,public_lng=excluded.public_lng,residential=excluded.residential,description=excluded.description,access_conditions=excluded.access_conditions,amenities=excluded.amenities,manual_approval=excluded.manual_approval,slot_minutes=excluded.slot_minutes,slot_price_paise=excluded.slot_price_paise,status='approved',available=true;
 insert into connectors(listing_id,connector_type,current_type,power_kw,vehicle_categories) values(lid,v->>'connector',v->>'current',(v->>'power')::numeric,array(select jsonb_array_elements_text(v->'vehicles'))) on conflict(listing_id) do update set connector_type=excluded.connector_type,current_type=excluded.current_type,power_kw=excluded.power_kw,vehicle_categories=excluded.vehicle_categories;
 delete from availability_schedules where listing_id=lid;
 for s in select * from jsonb_array_elements(v->'schedules') loop insert into availability_schedules(listing_id,day_of_week,opens_minute,closes_minute) values(lid,(s->>'day')::integer,(s->>'opens')::integer,(s->>'closes')::integer);end loop;
 update host_applications set listing_id=lid where id=a.id;
 end if;
 update host_applications set status=next_status,review_reason=reason_value,updated_at=now() where id=a.id returning * into a;
 insert into application_reviews(application_id,actor_id,status,reason,revision) values(a.id,u,next_status,reason_value,a.revision);
 insert into admin_audit_events(actor_id,event,entity_id) values(u,'application '||next_status,a.id);
 return application_json(a);
 elsif action_name='privacy_request' then
 kind_value:=payload->>'kind';reason_value:=trim(coalesce(payload->>'reason',''));
 if coalesce(kind_value,'') not in ('export','deletion') or length(reason_value)>1500 then raise exception 'Invalid privacy request';end if;
 insert into privacy_requests(user_id,kind,reason) values(u,kind_value,reason_value) on conflict(user_id,kind) where status='pending' do update set reason=excluded.reason returning id into pid;
 return jsonb_build_object('id',pid,'message','Your request is saved for operator review');
 elsif action_name='review_privacy_request' then
 if not is_admin() then raise exception 'Administrator MFA required' using errcode='42501';end if;
 next_status:=payload->>'status';reason_value:=trim(coalesce(payload->>'reason',''));
 if coalesce(next_status,'') not in ('fulfilled','rejected') or length(reason_value)<5 or length(reason_value)>1500 then raise exception 'Explain the privacy request resolution';end if;
 update privacy_requests set status=next_status,resolution=reason_value,resolved_at=now() where id=(payload->>'id')::uuid and status='pending' returning id into pid;
 if pid is null then raise exception 'Pending privacy request not found';end if;
 insert into admin_audit_events(actor_id,event,entity_id) values(u,'privacy request '||next_status,pid);return jsonb_build_object('message','Privacy request updated');
 elsif action_name='withdraw_waitlist' then
 delete from waitlist where email=lower((select email from profiles where id=u));
 return jsonb_build_object('message','Your waitlist interest has been withdrawn');
 else raise exception 'Unknown prelaunch action';end if;
end;$$;

create function public.export_account() returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();begin
 if u is null then raise exception 'Sign in first' using errcode='42501';end if;
 return jsonb_build_object('exportedAt',now(),'profile',(select jsonb_build_object('name',display_name,'email',email,'city',city,'interest',interest,'vehicle',vehicle,'createdAt',created_at) from profiles where id=u),
 'applications',coalesce((select jsonb_agg(application_json(a)) from host_applications a where owner_id=u),'[]'),
 'savedChargerIds',coalesce((select jsonb_agg(listing_id) from saved_chargers where user_id=u),'[]'),
 'privacyRequests',coalesce((select jsonb_agg(to_jsonb(p)-'user_id') from privacy_requests p where user_id=u),'[]'),
 'waitlist',coalesce((select jsonb_agg(to_jsonb(w)) from waitlist w join profiles p on lower(p.email)=w.email where p.id=u),'[]'),
 'bookings',coalesce((select jsonb_agg(booking_json(b)) from bookings b where driver_id=u),'[]'));
end;$$;

-- Only the server's verified-form path may call this operation. The source key is
-- a server-derived HMAC; callers never supply an IP identity directly.
create function public.server_submit_waitlist(payload jsonb,source_key text) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare email_value text;attempts_value integer;begin
 if source_key is null or length(source_key) not between 32 and 128 then raise exception 'Verified request source required';end if;
 email_value:=lower(trim(payload->>'email'));
 if coalesce((payload->>'consent')::boolean,false)=false or coalesce(payload->>'website','')<>'' or email_value is null or length(email_value)>254 or email_value !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or length(trim(coalesce(payload->>'city','')))<2 or length(payload->>'city')>80 or coalesce(payload->>'interest','') not in ('driver','host','both') or coalesce(payload->>'vehicle','') not in ('car','two-wheeler','both','none') or (payload->>'interest'<>'host' and payload->>'vehicle'='none') then raise exception 'Check the waitlist fields and consent';end if;
 -- Statement-level lock serializes each source, preventing concurrent cap bypass.
 perform pg_advisory_xact_lock(hashtextextended('lead:'||source_key,0));
 select attempts into attempts_value from waitlist_rate_limits where key_hash=source_key and window_start>now()-interval '1 hour';
 if coalesce(attempts_value,0)>=5 then return jsonb_build_object('limited',true,'message','Please try again later');end if;
 -- A separate global hourly quota protects the prelaunch budget across sources.
 -- Lock ordering is always source then global; the reserved key cannot be a
 -- server-derived source HMAC (source keys are at least 32 characters).
 perform pg_advisory_xact_lock(hashtextextended('lead:global',0));
 select attempts into attempts_value from waitlist_rate_limits where key_hash='lead-global' and window_start>now()-interval '1 hour';
 if coalesce(attempts_value,0)>=100 then return jsonb_build_object('limited',true,'message','Please try again later');end if;
 insert into waitlist_rate_limits(key_hash,window_start,attempts) values('lead-global',now(),1) on conflict(key_hash) do update set window_start=case when waitlist_rate_limits.window_start<=now()-interval '1 hour' then now() else waitlist_rate_limits.window_start end,attempts=case when waitlist_rate_limits.window_start<=now()-interval '1 hour' then 1 else waitlist_rate_limits.attempts+1 end;

 insert into waitlist_rate_limits(key_hash,window_start,attempts) values(source_key,now(),1) on conflict(key_hash) do update set window_start=case when waitlist_rate_limits.window_start<=now()-interval '1 hour' then now() else waitlist_rate_limits.window_start end,attempts=case when waitlist_rate_limits.window_start<=now()-interval '1 hour' then 1 else waitlist_rate_limits.attempts+1 end;
 insert into waitlist(email,city,interest,vehicle,consent_version) values(email_value,trim(payload->>'city'),payload->>'interest',payload->>'vehicle','prelaunch-v2') on conflict(email) do update set city=excluded.city,interest=excluded.interest,vehicle=excluded.vehicle,consent_at=now(),consent_version=excluded.consent_version;
 return jsonb_build_object('message','Your interest is saved. You can withdraw it from your account settings.');
end;$$;

-- Keep the tested simulator for private engineering, never as a production
-- prelaunch mutation path. All public callers must pass through this guard.
alter function public.marketplace_action(text,jsonb) rename to marketplace_action_legacy;
revoke all on function public.marketplace_action_legacy(text,jsonb) from public,anon,authenticated;
create function public.marketplace_action(action_name text,payload jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if action_name='waitlist' then raise exception 'Submit interest through the verified website form' using errcode='42501';end if;
 if action_name in ('hold','pay','cancel','host_failure','reject','no_show','accept','check_in','start_session','complete','dispute') and coalesce((select prelaunch from marketplace_settings where id=true),true) then raise exception 'Prelaunch: reservations and payment/session operations are disabled' using errcode='42501';end if;
 if action_name in ('create_listing','edit_listing') then raise exception 'Use the host application workflow';end if;
 return marketplace_action_legacy(action_name,payload);
end;$$;

-- Updating a verified Auth email keeps the private profile contact consistent.
create function public.sync_verified_profile_email() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$begin update profiles set email=coalesce(new.email,''),updated_at=now() where id=new.id;return new;end;$$;
create trigger profile_email_sync after update of email on auth.users for each row execute function public.sync_verified_profile_email();

revoke all on function public.is_admin_strong(),public.can_read_application_photo(text),public.validate_application_details(jsonb,boolean),public.application_json(public.host_applications),public.prelaunch_listings(integer,integer,text,text,text,text,text,integer,boolean),public.prelaunch_dashboard(integer,integer,text,text),public.prelaunch_action(text,jsonb),public.export_account(),public.server_submit_waitlist(jsonb,text),public.marketplace_action(text,jsonb),public.sync_verified_profile_email() from public,anon,authenticated;
grant execute on function public.is_admin_strong(),public.can_read_application_photo(text),public.prelaunch_listings(integer,integer,text,text,text,text,text,integer,boolean),public.marketplace_action(text,jsonb) to anon,authenticated;
grant execute on function public.prelaunch_dashboard(integer,integer,text,text),public.prelaunch_action(text,jsonb),public.export_account() to authenticated;
grant execute on function public.server_submit_waitlist(jsonb,text) to service_role;

create function public.prelaunch_listing(listing_id uuid) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$select public.listing_json(l) from public.charger_listings l where l.id=$1 and l.status='approved'$$;
create function public.prelaunch_application(application_id uuid) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$select public.application_json(a) from public.host_applications a where a.id=$1 and (a.owner_id=auth.uid() or public.is_admin())$$;
revoke all on function public.prelaunch_listing(uuid),public.prelaunch_application(uuid) from public,anon,authenticated;
grant execute on function public.prelaunch_listing(uuid) to anon,authenticated;
grant execute on function public.prelaunch_application(uuid) to authenticated;

revoke execute on function public.marketplace_snapshot(),public.listing_availability(uuid) from public,anon,authenticated;
