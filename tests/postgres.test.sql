\set ON_ERROR_STOP on
begin;
create function public.test_assert(ok boolean,label text) returns void language plpgsql as $$begin if ok is not true then raise exception 'FAIL: %',label;end if;raise notice 'PASS: %',label;end;$$;
create function public.test_denied(query text,label text) returns void language plpgsql as $$begin begin execute query;exception when insufficient_privilege then raise notice 'PASS: %',label;return;end;raise exception 'FAIL: expected access denial: %',label;end;$$;
create function public.test_failure(query text,fragment text,label text) returns void language plpgsql as $$begin begin execute query;exception when others then if position(fragment in sqlerrm)>0 then raise notice 'PASS: %',label;return;else raise;end if;end;raise exception 'FAIL: expected rejection: %',label;end;$$;
grant execute on function public.test_assert(boolean,text),public.test_denied(text,text),public.test_failure(text,text,text) to anon,authenticated;
insert into auth.users(id,email,raw_user_meta_data) values
('10000000-0000-4000-a000-000000000001','driver@test.invalid','{"display_name":"Driver","is_admin":true}'),
('10000000-0000-4000-a000-000000000002','host@test.invalid','{"display_name":"Host"}'),
('10000000-0000-4000-a000-000000000003','admin@test.invalid','{"display_name":"Admin"}'),
('10000000-0000-4000-a000-000000000004','other@test.invalid','{"display_name":"Other"}');
update profiles set is_admin=true where id='10000000-0000-4000-a000-000000000003';
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000001',true);
select test_assert(not is_admin(),'Auth metadata cannot grant admin');
select test_denied($q$update profiles set is_admin=true$q$,'Direct self-promotion is denied');
select test_assert((select count(*) from profiles)=1,'Profiles RLS hides other users');
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000002',true);
select marketplace_action('create_listing','{"name":"Test Courtyard","city":"Mumbai","area":"Bandra West","lat":19.061,"lng":72.833,"connector":"Type 2","current":"AC","power":7.4,"vehicles":["car"],"price":20000,"duration":120,"opens":6,"closes":24,"description":"An authorized test-only facility in a disposable test transaction.","access":"Ask the host for entry guidance.","amenities":["Parking"],"image":"/images/courtyard.svg","manualApproval":false,"residential":true,"authorized":true}'::jsonb)->>'id' as listing \gset
select test_assert((select status='pending' from charger_listings where id=:'listing'),'New listings require moderation');
select test_assert((select public_lat=19.06 and public_lng=72.83 from charger_listings where id=:'listing'),'Residential coordinates are rounded in the database');
select test_denied($q$update charger_listings set status='approved'$q$,'Host cannot bypass moderation with direct writes');
select test_denied(format($q$select marketplace_action('moderate','{"id":"%s","status":"approved"}')$q$,:'listing'),'Host cannot call admin moderation');
set local role anon;select set_config('request.jwt.claim.sub','',true);
select test_assert((select count(*) from charger_listings)=0,'Public RLS hides pending listings');
select test_denied('select * from profiles','Anonymous access to private profiles denied');
select test_assert(jsonb_array_length(marketplace_snapshot()->'bookings')=0,'Public snapshots reveal no bookings');
select marketplace_action('waitlist','{"email":"WAITLIST@TEST.INVALID","city":"Pune","interest":"both","vehicle":"car","consent":true,"website":""}');
select marketplace_action('waitlist','{"email":"waitlist@test.invalid","city":"Pune","interest":"both","vehicle":"car","consent":true,"website":""}');
select test_denied('select * from waitlist','Waitlist emails inaccessible to anonymous users');
set local role authenticated;select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000003',true);
select test_assert((select count(*) from waitlist)=1,'Waitlist duplicate emails normalized and deduplicated');
select marketplace_action('moderate',jsonb_build_object('id',:'listing','status','approved'));
select test_assert((select status='approved' from charger_listings where id=:'listing'),'Admin can approve a listing');
set local role anon;select set_config('request.jwt.claim.sub','',true);
select test_assert((select count(*) from charger_listings)=1,'Anonymous users can read approved listings through RLS');
set local role authenticated;
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000001',true);
select test_assert((select count(*) from waitlist)=0,'Driver RLS hides waitlist emails');
select test_denied(format($q$select marketplace_action('toggle_listing','{"id":"%s"}')$q$,:'listing'),'Other drivers cannot pause a host listing');
select test_denied('update marketplace_settings set prelaunch=false','Users cannot disable prelaunch mode');
select test_failure(format($q$select marketplace_action('hold','{"listingId":"%s","start":"2030-01-01T00:30:00Z"}')$q$,:'listing'),'Prelaunch','Backend blocks prelaunch bookings');
reset role;update marketplace_settings set prelaunch=false;
set local role authenticated;select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000001',true);
select (to_char(timezone('Asia/Kolkata',now())+interval '1 day','YYYY-MM-DD')||'T06:00:00+05:30') as starts \gset
select marketplace_action('hold',jsonb_build_object('listingId',:'listing','start',:'starts'))->>'id' as booking \gset
select test_assert((marketplace_snapshot()->'bookings'->0->>'deposit')::integer=6000,'Postgres uses a 30% deposit in paise');
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000004',true);
select test_assert(jsonb_array_length(marketplace_snapshot()->'bookings')=0,'Other drivers cannot read a booking');
select test_failure(format($q$select marketplace_action('hold','{"listingId":"%s","start":"%s"}')$q$,:'listing',:'starts'),'reserved','Database rejects overlapping holds');
select test_denied(format($q$select marketplace_action('cancel','{"bookingId":"%s"}')$q$,:'booking'),'Other driver cannot cancel');
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000001',true);
select marketplace_action('pay',jsonb_build_object('bookingId',:'booking','kind','deposit','outcome','success','idempotencyKey','pg-test-deposit'));
select test_assert((marketplace_action('pay',jsonb_build_object('bookingId',:'booking','kind','deposit','outcome','success','idempotencyKey','pg-test-deposit'))->>'duplicate')::boolean,'Postgres payment callback is idempotent');
select test_assert((select count(*) from payment_records)=1,'Duplicate callbacks do not add payment records');
select marketplace_action('pay',jsonb_build_object('bookingId',:'booking','kind','balance','outcome','success','idempotencyKey','pg-test-balance'));
select test_assert((marketplace_snapshot()->'bookings'->0->>'paymentStatus')='paid','Balance payment is separate and verified');
select test_denied('select check_in_code from bookings','Direct booking-code column reads are denied');
select test_assert(length(marketplace_snapshot()->'bookings'->0->>'checkInCode')=6,'Driver can read only their own check-in code');
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000002',true);
select test_assert((marketplace_snapshot()->'bookings'->0->>'checkInCode')='','Host snapshot hides the driver secret');
select test_failure(format($q$select marketplace_action('complete','{"bookingId":"%s"}')$q$,:'booking'),'active','Postgres rejects invalid session transitions');
select marketplace_action('host_failure',jsonb_build_object('bookingId',:'booking'));
select test_assert((select amount_paise from refunds where booking_id=:'booking')=20000,'Host failure refunds the entire payment');
select test_assert((select sum(amount_paise) from transaction_ledger where booking_id=:'booking')=0,'Receipt ledger nets to zero after full refund');
insert into storage.objects(bucket_id,name) values('charger-photos','10000000-0000-4000-a000-000000000002/test.jpg');
select test_denied($q$insert into storage.objects(bucket_id,name) values('charger-photos','10000000-0000-4000-a000-000000000001/other.jpg')$q$,'Storage blocks uploads to another owner folder');
select test_denied('delete from transaction_ledger','Ledger records cannot be deleted by application users');
reset role;
select test_assert((select count(*) from pg_tables where schemaname='public' and not rowsecurity)=0,'Every public table has RLS enabled');
-- A 50% deposit is a setting change, not an application code change.
update marketplace_settings set deposit_percent=50;
set local role authenticated;select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000001',true);
select marketplace_action('hold',jsonb_build_object('listingId',:'listing','start',:'starts'))->>'id' as booking2 \gset
select test_assert((marketplace_snapshot()->'bookings'->0->>'deposit')::integer=10000 or (marketplace_snapshot()->'bookings'->1->>'deposit')::integer=10000,'Postgres supports a configurable 50% deposit');
reset role;update slot_holds set expires_at=now()-interval '1 minute' where booking_id=:'booking2';
set local role authenticated;
select test_assert(exists(select 1 from jsonb_array_elements(marketplace_snapshot()->'bookings') x where x->>'id'=:'booking2' and x->>'status'='expired'),'Expired holds are released by backend reconciliation');
-- Booked drivers retain enough listing data to cancel even after moderation disables it.
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000003',true);
select marketplace_action('moderate',jsonb_build_object('id',:'listing','status','disabled'));
set local role anon;select set_config('request.jwt.claim.sub','',true);
select test_assert((select count(*) from charger_listings)=0,'Anonymous listing RLS works and hides disabled facilities');
set local role authenticated;select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000001',true);
select test_assert(jsonb_array_length(marketplace_snapshot()->'listings')=1,'A booked driver retains their disabled listing details');
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000004',true);
select test_assert(jsonb_array_length(marketplace_snapshot()->'listings')=0,'An unrelated driver cannot read disabled listings');
rollback;
