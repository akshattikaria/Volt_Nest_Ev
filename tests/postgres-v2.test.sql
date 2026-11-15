\set ON_ERROR_STOP on
begin;
create function public.test_assert(ok boolean,label text) returns void language plpgsql as $$begin if ok is not true then raise exception 'FAIL: %',label;end if;raise notice 'PASS: %',label;end;$$;
create function public.test_denied(query text,label text) returns void language plpgsql as $$begin begin execute query;exception when insufficient_privilege then raise notice 'PASS: %',label;return;end;raise exception 'FAIL: expected access denial: %',label;end;$$;
create function public.test_failure(query text,fragment text,label text) returns void language plpgsql as $$begin begin execute query;exception when others then if position(fragment in sqlerrm)>0 then raise notice 'PASS: %',label;return;else raise;end if;end;raise exception 'FAIL: expected rejection: %',label;end;$$;
grant execute on function public.test_assert(boolean,text),public.test_denied(text,text),public.test_failure(text,text,text) to anon,authenticated,service_role;
insert into auth.users(id,email,raw_user_meta_data) values
('10000000-0000-4000-a000-000000000001','driver@test.invalid','{"display_name":"Driver","is_admin":true}'),
('10000000-0000-4000-a000-000000000002','host@test.invalid','{"display_name":"Host"}'),
('10000000-0000-4000-a000-000000000003','admin@test.invalid','{"display_name":"Admin"}'),
('10000000-0000-4000-a000-000000000004','other@test.invalid','{"display_name":"Other"}');
update profiles set is_admin=true where id='10000000-0000-4000-a000-000000000003';
insert into storage.objects(bucket_id,name) values('charger-drafts','10000000-0000-4000-a000-000000000002/20000000-0000-4000-a000-000000000001.webp');
select test_assert((select commission_percent=0 and prelaunch from marketplace_settings),'New settings use zero commission and keep prelaunch closed');
select test_assert((select commission_percent=12 and commission_paise=2400 and deposit_paise=6000 from bookings where id='90000000-0000-4000-a000-000000000004'),'Migration preserves historical booking policy snapshots');
select test_assert((select amount_paise=2400 from transaction_ledger where booking_id='90000000-0000-4000-a000-000000000004' and kind='commission'),'Migration preserves historical ledger amounts');
select test_assert((select net_paise=17600 from host_earnings where booking_id='90000000-0000-4000-a000-000000000004'),'Migration preserves historical host earnings');
select test_assert(not (select public from storage.buckets where id='charger-drafts'),'Application media bucket is private');
set local role anon;select set_config('request.jwt.claim.sub','',true);
select test_denied($q$select marketplace_action('waitlist','{}')$q$,'Anonymous callers cannot bypass verified waitlist form');
select test_denied($q$select server_submit_waitlist('{}','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')$q$,'Anonymous callers cannot execute server-only lead writes');
select test_denied('select * from host_applications','Anonymous application reads are forbidden');
select test_denied('select marketplace_snapshot()','Deprecated snapshot RPC is no longer an aggregation bypass');
select test_assert((select count(*) from storage.objects where bucket_id='charger-drafts')=0,'Anonymous users cannot read unapproved photos');
set local role authenticated;select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000002',true);
select prelaunch_action('save_application','{"details":{"name":"A partial draft"}}')->>'id' as app \gset
select test_assert((select details->>'name'='A partial draft' from host_applications where id=:'app'),'Incomplete drafts are saved without creating a public listing');
select test_assert((select count(*) from charger_listings)=0,'Saving a draft does not add a public listing');
select test_assert(prelaunch_application(:'app')->>'id'=:'app','Application detail lookup returns the owner draft');
select prelaunch_action('save_application',jsonb_build_object('id',:'app','details','{"name":"Draft with optional power","power":7.4}'::jsonb));
select prelaunch_action('save_application',jsonb_build_object('id',:'app','replaceDetails',true,'details','{"name":"A partial draft"}'::jsonb));
select test_assert(not (prelaunch_application(:'app')->'details'?'power'),'Replacing a draft clears removed optional fields');
select test_failure(format($q$select prelaunch_action('submit_application','{"id":"%s"}')$q$,:'app'),'Complete','Incomplete application cannot be submitted');
select test_denied($q$insert into storage.objects(bucket_id,name) values('charger-drafts','10000000-0000-4000-a000-000000000002/new.webp')$q$,'Direct uploads cannot bypass server-side image sanitization');
select test_assert((select count(*) from storage.objects where bucket_id='charger-drafts')=1,'Owner may sign and view their uploaded draft image');
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000004',true);
select test_assert((select count(*) from host_applications)=0,'Application RLS isolates owners');
select test_assert(prelaunch_application(:'app') is null,'Application detail lookup hides another owner draft');
select test_denied(format($q$select prelaunch_action('save_application','{"id":"%s","details":{"name":"Stolen draft"}}')$q$,:'app'),'Other users cannot edit an application');
select test_assert((select count(*) from storage.objects where bucket_id='charger-drafts')=0,'Other owners cannot read private image keys');
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000002',true);
select prelaunch_action('save_application',jsonb_build_object('id',:'app','details','{"name":"A weekday charging space","city":"Mumbai","area":"Bandra West","lat":19.061,"lng":72.833,"connector":"Type 2","current":"AC","power":7.4,"vehicles":["car"],"price":20000,"duration":120,"description":"An authorized charging facility used only for disposable policy testing.","access":"Arrange entry with the authorized host.","amenities":["Parking"],"manualApproval":false,"residential":true,"authorized":true,"schedules":[{"day":1,"opens":360,"closes":1200}],"photos":[{"key":"10000000-0000-4000-a000-000000000002/20000000-0000-4000-a000-000000000001.webp"}]}'::jsonb));
select prelaunch_action('submit_application',jsonb_build_object('id',:'app'));
select test_failure(format($q$select prelaunch_action('save_application','{"id":"%s","details":{"name":"Changed during review"}}')$q$,:'app'),'Wait for review','Submitted applications cannot change under a reviewer');
select test_denied(format($q$select prelaunch_action('review_application','{"id":"%s","status":"approved"}')$q$,:'app'),'Host cannot approve their own application');
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000003',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select test_assert(not is_admin(),'An administrator flag alone does not grant sensitive access');
select test_assert((select count(*) from host_applications)=0,'Administrator at AAL1 cannot read another host application');
select test_denied(format($q$select prelaunch_action('review_application','{"id":"%s","status":"approved"}')$q$,:'app'),'Administrator review requires MFA');
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select test_assert(is_admin(),'Administrator MFA enables restricted review');
select test_failure(format($q$select prelaunch_action('review_application','{"id":"%s","status":"changes_requested","reason":""}')$q$,:'app'),'explain','Change requests require actionable review reasons');
select prelaunch_action('review_application',jsonb_build_object('id',:'app','expectedRevision',(prelaunch_application(:'app')->>'revision')::integer,'expectedSubmissionVersion',(prelaunch_application(:'app')->>'submissionVersion')::integer,'status','changes_requested','reason','Please clarify the access conditions.'));
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000002',true);
select prelaunch_action('save_application',jsonb_build_object('id',:'app','details',jsonb_build_object('access','Host will meet the driver at the signed parking entry.')));
select prelaunch_action('submit_application',jsonb_build_object('id',:'app'));
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000003',true);
select prelaunch_action('review_application',jsonb_build_object('id',:'app','expectedRevision',(prelaunch_application(:'app')->>'revision')::integer,'expectedSubmissionVersion',(prelaunch_application(:'app')->>'submissionVersion')::integer,'status','approved','reason','Reviewed for prelaunch publication.'))->>'listingId' as listing \gset
select test_assert((select public_lat=19.06 and public_lng=72.83 from charger_listings where id=:'listing'),'Publication rounds residential coordinates in SQL');
select test_assert((select count(*) from availability_schedules where listing_id=:'listing')=1,'Publication preserves a weekday-only schedule');
select test_assert(jsonb_array_length(prelaunch_dashboard()->'reviews')=4,'Application submission and review history is auditable');
set local role anon;select set_config('request.jwt.claim.sub','',true);
select test_assert(jsonb_array_length(prelaunch_listings()->'listings')=1,'Approved weekday-only facilities appear in discovery');
select test_assert(prelaunch_listing(:'listing')->>'id'=:'listing','Public detail lookup retrieves an approved listing by UUID');
select test_assert(prelaunch_listing('90000000-0000-4000-a000-000000000003') is null,'Public detail lookup hides disabled historical facilities');
select test_assert(jsonb_array_length(prelaunch_listings(1,20,'','Mumbai','CCS2')->'listings')=0,'Public paginated queries apply connector filters');
select test_assert((prelaunch_listings(1,20,'weekday')->'pagination'->>'total')::integer=1,'Public search reports a filtered result count');
select test_assert((select count(*) from storage.objects where bucket_id='charger-drafts')=1,'Only approved listing photos become publicly signable');
set local role authenticated;select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000001',true);
select prelaunch_action('toggle_saved',jsonb_build_object('listingId',:'listing'));
select test_assert(jsonb_array_length(prelaunch_dashboard()->'savedIds')=1,'Saved chargers persist for the authenticated driver');
select test_assert(prelaunch_dashboard()->'savedListings'->0->>'id'=:'listing','Saved charger details are fetched independently of the public result page');
select prelaunch_action('update_profile','{"name":"Updated driver","city":"Pune","interest":"driver","vehicle":"car","is_admin":true}');
select test_assert(not is_admin(),'Profile updates never promote users');
select test_assert(prelaunch_dashboard()->'profile'->>'city'='Pune','Driver interests are persisted in their profile');
select test_assert(export_account()->'profile'->>'name'='Updated driver','Account export includes only the requesting profile');
select test_assert(jsonb_array_length(export_account()->'applications')=0,'Account export excludes other hosts applications');
select prelaunch_action('privacy_request','{"kind":"deletion","reason":"Remove my prelaunch account"}')->>'id' as privacy \gset
select prelaunch_action('privacy_request','{"kind":"deletion","reason":"Confirmed request"}');
select test_assert(jsonb_array_length(prelaunch_dashboard()->'privacyRequests')=1,'Duplicate pending privacy requests remain idempotent');
select test_denied(format($q$select prelaunch_action('review_privacy_request','{"id":"%s","status":"fulfilled","reason":"Checked the request"}')$q$,:'privacy'),'Ordinary users cannot process privacy requests');
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000003',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select prelaunch_action('review_privacy_request',jsonb_build_object('id',:'privacy','status','fulfilled','reason','Identity checked; requested deletion was completed.'));
select test_assert((select status='fulfilled' and resolution='Identity checked; requested deletion was completed.' and resolved_at is not null from privacy_requests where id=:'privacy'),'MFA administrator records a fulfilled privacy request and resolution');
select test_assert(exists(select 1 from admin_audit_events where entity_id=:'privacy' and actor_id='10000000-0000-4000-a000-000000000003' and event='privacy request fulfilled'),'Privacy request resolution creates an administrator audit event');
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000001',true);
select test_assert(export_account()->'privacyRequests'->0->>'status'='fulfilled','Owner account export includes the resolved privacy request');

select test_denied($q$select marketplace_action_legacy('waitlist','{}')$q$,'Legacy security-definer functions are not a bypass');
select test_denied($q$select marketplace_action('hold','{}')$q$,'Prelaunch denies direct reservation attempts');
select test_denied($q$select marketplace_action('pay','{}')$q$,'Prelaunch denies payment mutations');
select test_denied($q$select marketplace_action('cancel','{}')$q$,'Prelaunch denies legacy financial cancellations');
select test_denied($q$select marketplace_action('check_in','{}')$q$,'Prelaunch denies check-in mutations');
select test_denied($q$select marketplace_action('complete','{}')$q$,'Prelaunch denies charging completion mutations');
select test_denied($q$select marketplace_action('dispute','{}')$q$,'Prelaunch denies legacy dispute mutations');
set local role service_role;
select server_submit_waitlist('{"email":"DRIVER@TEST.INVALID","city":"Pune","interest":"driver","vehicle":"car","consent":true,"website":""}','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
select server_submit_waitlist('{"email":"driver@test.invalid","city":"Mumbai","interest":"driver","vehicle":"car","consent":true,"website":""}','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
select test_assert(not coalesce((server_submit_waitlist('{"email":"driver@test.invalid","city":"Mumbai","interest":"driver","vehicle":"car","consent":true,"website":""}','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')->>'limited')::boolean,false),'Verified server submissions below the durable cap succeed');
select server_submit_waitlist('{"email":"driver@test.invalid","city":"Mumbai","interest":"driver","vehicle":"car","consent":true,"website":""}','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
select server_submit_waitlist('{"email":"driver@test.invalid","city":"Mumbai","interest":"driver","vehicle":"car","consent":true,"website":""}','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa');
select test_assert((server_submit_waitlist('{"email":"driver@test.invalid","city":"Mumbai","interest":"driver","vehicle":"car","consent":true,"website":""}','aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa')->>'limited')::boolean,'Persistent limits reject repeated server submissions');
reset role;
update waitlist_rate_limits set attempts=100,window_start=now() where key_hash='lead-global';
set local role service_role;
select test_assert((server_submit_waitlist('{"email":"driver@test.invalid","city":"Mumbai","interest":"driver","vehicle":"car","consent":true,"website":""}','bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb')->>'limited')::boolean,'Global hourly quota blocks a fresh source at 100 submissions');
reset role;
select test_assert((select attempts=100 from waitlist_rate_limits where key_hash='lead-global'),'A blocked global quota does not reset or increase the existing counter');
update waitlist_rate_limits set window_start=now()-interval '2 hours' where key_hash='lead-global';
set local role service_role;
select test_assert(not coalesce((server_submit_waitlist('{"email":"driver@test.invalid","city":"Mumbai","interest":"driver","vehicle":"car","consent":true,"website":""}','cccccccccccccccccccccccccccccccc')->>'limited')::boolean,false),'An expired global quota allows a fresh source again');
reset role;
select test_assert((select attempts=1 and window_start>now()-interval '1 minute' from waitlist_rate_limits where key_hash='lead-global'),'The global quota starts a new hourly window atomically');
set local role service_role;

set local role authenticated;select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000003',true);
select test_assert(jsonb_array_length(prelaunch_dashboard()->'waitlist')=1,'Admin MFA sees deduplicated normalized waitlist');
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select test_assert(jsonb_array_length(prelaunch_dashboard()->'waitlist')=0,'Admin AAL1 dashboard cannot leak lead emails');
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000001',true);
select prelaunch_action('withdraw_waitlist','{}');
select test_assert(jsonb_array_length(export_account()->'waitlist')=0,'Verified account can withdraw its own waitlist consent');
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000002',true);
select prelaunch_action('save_application',jsonb_build_object('id',:'app','details',jsonb_build_object('name','Changed listing for another review')));
set local role anon;select set_config('request.jwt.claim.sub','',true);
select test_assert(jsonb_array_length(prelaunch_listings()->'listings')=0,'Editing an approved application removes its public listing until review');
select test_assert((select count(*) from storage.objects where bucket_id='charger-drafts')=0,'Previously approved photos become private again after a revision');
reset role;
-- Create more than a public result page to exercise saved lookup and hard cap.
create temporary table cap_chargers as select gen_random_uuid() as id,i from generate_series(1,100)i;
grant select on cap_chargers to authenticated;
insert into charger_listings(id,host_id,name,city,area,public_lat,public_lng,description,access_conditions,slot_minutes,slot_price_paise,status)
 select c.id,'10000000-0000-4000-a000-000000000002','Cap test space '||c.i,'Pune','Test district',18.52,73.85,'Disposable policy-test facility, never production sample data.','Coordinate entry with the host.',60,10000,'approved' from cap_chargers c;
insert into connectors(listing_id,connector_type,current_type,power_kw,vehicle_categories)
 select c.id,'Type 2','AC',7.4,array['car'] from cap_chargers c;
insert into availability_schedules(listing_id,day_of_week,opens_minute,closes_minute)
 select c.id,1,360,1200 from cap_chargers c;
-- Current discovery requires a reviewed v2 application, not merely a legacy status flag.
insert into host_applications(owner_id,listing_id,status,details)
 select '10000000-0000-4000-a000-000000000002',c.id,'approved',jsonb_build_object('name','Cap test space '||c.i,'city','Pune') from cap_chargers c;
set local role authenticated;select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000001',true);
do $$declare item record;begin for item in select id from cap_chargers where i<=99 loop perform prelaunch_action('toggle_saved',jsonb_build_object('listingId',item.id));end loop;end;$$;
select test_assert(jsonb_array_length(prelaunch_dashboard()->'savedIds')=100,'Saved charger capacity is enforced server-side at 100');
select test_assert(jsonb_array_length(prelaunch_dashboard()->'savedListings')=99,'Saved lookup includes approved entries beyond the first public page and hides pending ones');
select test_failure(format($q$select prelaunch_action('toggle_saved','{"listingId":"%s"}')$q$,(select id from cap_chargers where i=100)),'100','The next saved charger is rejected at the hard cap');
select set_config('request.jwt.claim.sub','10000000-0000-4000-a000-000000000004',true);
select test_assert(jsonb_array_length(prelaunch_dashboard()->'savedListings')=0,'Saved listing details never leak another users bookmarks');
reset role;
update auth.users set email='verified-new@test.invalid' where id='10000000-0000-4000-a000-000000000001';
select test_assert((select email='verified-new@test.invalid' from profiles where id='10000000-0000-4000-a000-000000000001'),'Verified Auth email changes synchronize the private contact');
select test_assert((select count(*) from pg_tables where schemaname='public' and not rowsecurity)=0,'All new and existing application tables retain RLS');
rollback;
