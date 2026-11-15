\set ON_ERROR_STOP on
-- Disposable harness only. All fixtures, including reset bucket rows, roll back.
begin;
create function public.test_assert(ok boolean,label text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FAIL: %',label;end if;raise notice 'PASS: %',label;end;$$;
create function public.test_denied(query text,label text) returns void language plpgsql as $$
begin begin execute query;exception when insufficient_privilege then raise notice 'PASS: %',label;return;end;raise exception 'FAIL: expected denial: %',label;end;$$;
create function public.test_rejected(query text,label text) returns void language plpgsql as $$
begin begin execute query;exception when others then raise notice 'PASS: %',label;return;end;raise exception 'FAIL: expected rejection: %',label;end;$$;
grant execute on function public.test_assert(boolean,text),public.test_denied(text,text),public.test_rejected(text,text) to anon,authenticated,service_role;
delete from public.photo_uploads;
delete from storage.objects where bucket_id='charger-drafts';
insert into auth.users(id,email,raw_user_meta_data) values
 ('70000000-0000-4000-a000-000000000001','upload-host@example.invalid','{"display_name":"Upload host"}'),
 ('70000000-0000-4000-a000-000000000002','upload-other@example.invalid','{"display_name":"Other upload host"}');

set local role anon;
select test_denied($q$select server_photo_upload('reserve','{}')$q$,'Anonymous callers cannot bypass upload admission');
select test_denied('select * from photo_uploads','Anonymous callers cannot read upload ownership');
set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-a000-000000000001',true);
select test_denied($q$select server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000001"}')$q$,'Ordinary users cannot reserve or mutate upload budgets directly');
select test_denied('update photo_upload_policy set global_bytes=999999999','Users cannot raise the storage budget');
reset role;

savepoint scenario;
set local role service_role;
select test_rejected($q$select server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000099"}')$q$,'A reservation requires an existing profile');
select server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000001"}') as first \gset
select test_assert(:'first'::jsonb->>'key' like '70000000-0000-4000-a000-000000000001/%','The backend generates an immutable owner-prefixed key');
select server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000001"}') as second \gset
select test_assert((server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000001"}')->>'limited')::boolean,'Per-account concurrent decode slots are bounded');
select server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000002"}');
select server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000002"}');
select test_assert((server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000002"}')->>'limited')::boolean,'Global concurrent decode slots are bounded');
reset role;
rollback to scenario;

update photo_upload_policy set account_objects=1 where id=true;
set local role service_role;
select server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000001"}');
select test_assert(server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000001"}')->>'reason'='storage','Pending reservations count against object quotas before Storage writes');
reset role;
rollback to scenario;
update photo_upload_policy set global_bytes=5242880 where id=true;
set local role service_role;
select server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000001"}');
select test_assert(server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000002"}')->>'reason'='storage','Global byte quota includes the worst-case bytes of pending uploads');
reset role;
rollback to scenario;
update photo_upload_policy set account_bytes=5242880 where id=true;
insert into storage.objects(bucket_id,name,metadata) values('charger-drafts','70000000-0000-4000-a000-000000000001/71000000-0000-4000-a000-000000000099.webp','{"size":100}');
set local role service_role;
select test_assert(server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000001"}')->>'reason'='storage','Untracked legacy objects consume account bytes');
reset role;
rollback to scenario;
update photo_upload_policy set global_bytes=5242880 where id=true;
insert into storage.objects(bucket_id,name,metadata) values('charger-drafts','legacy-unparseable-key','{}');
set local role service_role;
select test_assert(server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000002"}')->>'reason'='storage','Legacy objects with unknown owners or sizes still consume global capacity');
reset role;
rollback to scenario;

update photo_upload_policy set account_hourly=1 where id=true;
set local role service_role;
select server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000001"}') as failed \gset
select server_photo_upload('abandon',jsonb_build_object('id',:'failed'::jsonb->>'id'));
select test_assert(server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000001"}')->>'reason'='busy','Failed uploads remain charged to the hourly attempt limit');
reset role;
rollback to scenario;
update photo_upload_policy set global_hourly=1 where id=true;
set local role service_role;
select server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000001"}');
select test_assert(server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000002"}')->>'reason'='busy','A different account cannot bypass the global hourly limit');
reset role;
rollback to scenario;

set local role service_role;
select server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000001"}') as item \gset
select test_rejected(format($q$select server_photo_upload('finish','{"id":"%s","bytes":100}')$q$,:'item'::jsonb->>'id'),'Finalization requires the actual stored object');
reset role;
insert into storage.objects(bucket_id,name,metadata) values('charger-drafts',:'item'::jsonb->>'key','{"size":100}');
set local role service_role;
select test_rejected(format($q$select server_photo_upload('finish','{"id":"%s","bytes":5242881}')$q$,:'item'::jsonb->>'id'),'Sanitized bytes cannot exceed the reserved limit');
select test_rejected(format($q$select server_photo_upload('finish','{"id":"%s","bytes":1.5}')$q$,:'item'::jsonb->>'id'),'Fractional byte counts are rejected');
select server_photo_upload('finish',jsonb_build_object('id',:'item'::jsonb->>'id','bytes',100));
select test_rejected(format($q$select server_photo_upload('finish','{"id":"%s","bytes":100}')$q$,:'item'::jsonb->>'id'),'Finalization cannot mutate an already-finalized record');
reset role;
select test_assert((select actual_bytes=100 and state='ready' from photo_uploads where id=(:'item'::jsonb->>'id')::uuid),'Only successful finalization records actual bytes');
update photo_uploads set created_at=now()-interval '25 hours' where id=(:'item'::jsonb->>'id')::uuid;
set local role authenticated;
select set_config('request.jwt.claim.sub','70000000-0000-4000-a000-000000000001',true);
select prelaunch_action('save_application',jsonb_build_object('details',jsonb_build_object('photos',jsonb_build_array(jsonb_build_object('key',:'item'::jsonb->>'key'))))) as app \gset
set local role service_role;
select test_assert(jsonb_array_length(server_photo_upload('claim_cleanup','{}')->'claims')=0,'Referenced draft photos cannot be claimed even after 24 hours');
set local role authenticated;
select prelaunch_action('save_application',jsonb_build_object('id',:'app'::jsonb->>'id','details','{"photos":[]}'::jsonb));
set local role service_role;
select server_photo_upload('claim_cleanup','{}') as cleanup \gset
select test_assert(jsonb_array_length(:'cleanup'::jsonb->'claims')=1,'An old unreferenced photo receives a bounded cleanup claim');
select test_assert(jsonb_array_length(server_photo_upload('claim_cleanup','{}')->'claims')=0,'A deletion claim cannot be immediately acquired by another cleanup worker');
select test_assert(not (server_photo_upload('ack_cleanup',jsonb_build_object('id',:'item'::jsonb->>'id'))->>'removed')::boolean,'Acknowledgment cannot free bytes while the object still exists');
set local role authenticated;
select test_rejected(format($q$select prelaunch_action('save_application','{"id":"%s","details":{"photos":[{"key":"%s"}]}}')$q$,:'app'::jsonb->>'id',:'item'::jsonb->>'key'),'A claimed photo cannot be reattached during deletion');
reset role;
delete from storage.objects where bucket_id='charger-drafts' and name=:'item'::jsonb->>'key';
set local role service_role;
select test_assert((server_photo_upload('ack_cleanup',jsonb_build_object('id',:'item'::jsonb->>'id'))->>'removed')::boolean,'Acknowledgment frees the tracked object only after Storage removal');
select test_assert(not (server_photo_upload('ack_cleanup',jsonb_build_object('id',:'item'::jsonb->>'id'))->>'removed')::boolean,'Duplicate cleanup acknowledgment is idempotent');
reset role;
rollback to scenario;

set local role service_role;
select server_photo_upload('reserve','{"ownerId":"70000000-0000-4000-a000-000000000001"}') as expired \gset
reset role;
update photo_uploads set expires_at=now()-interval '1 minute' where id=(:'expired'::jsonb->>'id')::uuid;
set local role service_role;
select test_assert(jsonb_array_length(server_photo_upload('claim_cleanup','{}')->'claims')=1,'Expired pending uploads can be reclaimed even when no object was written');
select test_rejected(format($q$select server_photo_upload('finish','{"id":"%s","bytes":100}')$q$,:'expired'::jsonb->>'id'),'A stale upload worker cannot finalize a reclaimed reservation');
reset role;
select test_assert((select relrowsecurity from pg_class where oid='photo_uploads'::regclass),'Upload ownership records enable RLS');
select test_assert((select relrowsecurity from pg_class where oid='photo_upload_policy'::regclass),'Upload policy enables RLS');
select test_assert(not exists(select 1 from pg_policies where schemaname='storage' and tablename='objects' and policyname='orphan_draft_photo_delete'),'Direct owner deletion cannot race a new photo reference');
rollback;
