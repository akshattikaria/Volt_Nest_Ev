\set ON_ERROR_STOP on
begin;
create function public.test_assert(ok boolean,label text) returns void language plpgsql as $$begin if ok is not true then raise exception 'FAIL: %',label;end if;raise notice 'PASS: %',label;end;$$;
create function public.test_denied(query text,label text) returns void language plpgsql as $$begin begin execute query;exception when insufficient_privilege then raise notice 'PASS: %',label;return;end;raise exception 'FAIL: expected denial: %',label;end;$$;
create function public.test_domain_error(query text,label text) returns void language plpgsql as $$begin begin execute query;exception when raise_exception then raise notice 'PASS: %',label;return;end;raise exception 'FAIL: expected action rejection: %',label;end;$$;
create function public.test_failure(query text,label text) returns void language plpgsql as $$begin begin execute query;exception when invalid_parameter_value then raise notice 'PASS: %',label;return;end;raise exception 'FAIL: expected invalid parameter: %',label;end;$$;
grant execute on function public.test_assert(boolean,text),public.test_denied(text,text),public.test_failure(text,text),public.test_domain_error(text,text) to anon,authenticated;
insert into auth.users(id,email,raw_user_meta_data) values
('20000000-0000-4000-a000-000000000001','notification-host@test.invalid','{"display_name":"Host"}'),
('20000000-0000-4000-a000-000000000002','notification-admin@test.invalid','{"display_name":"Administrator"}'),
('20000000-0000-4000-a000-000000000003','notification-other@test.invalid','{"display_name":"Other member"}'),
('20000000-0000-4000-a000-000000000004','notification-admin2@test.invalid','{"display_name":"Second administrator"}');
update profiles set is_admin=true where id in ('20000000-0000-4000-a000-000000000002','20000000-0000-4000-a000-000000000004');
insert into storage.objects(bucket_id,name) values('charger-drafts','20000000-0000-4000-a000-000000000001/20000000-0000-4000-a000-000000000009.webp');
set local role anon;select set_config('request.jwt.claim.sub','',true);
select test_denied('select notification_inbox()','Anonymous callers cannot read an inbox');
select test_denied('select * from notifications','Anonymous callers cannot read notification rows');
set local role authenticated;select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000001',true);
select prelaunch_action('save_application','{"details":{"name":"Notification test charging space","city":"Pune","area":"Kothrud","lat":18.507,"lng":73.807,"connector":"Type 2","current":"AC","power":7.4,"vehicles":["car"],"price":20000,"duration":120,"description":"An authorized facility used only for disposable notification integration tests.","access":"Arrange entry with the authorized operator.","amenities":[],"manualApproval":false,"residential":true,"authorized":true,"schedules":[{"day":1,"opens":360,"closes":1200}],"photos":[{"key":"20000000-0000-4000-a000-000000000001/20000000-0000-4000-a000-000000000009.webp"}]}}')->>'id' as app \gset
select test_assert((notification_inbox()->>'unreadCount')::integer=0,'Saving an application draft does not send premature notifications');
select prelaunch_action('submit_application',jsonb_build_object('id',:'app'));
select test_assert(jsonb_array_length(notification_inbox()->'items')=0,'A host submission notifies administrators, not unrelated owner outcomes');
select test_denied('update notifications set read_at=clock_timestamp()','Recipients cannot bypass controlled read-state RPCs');
select test_denied('delete from notifications','Recipients cannot delete delivery history directly');
select test_denied('select notify_application_review()','Callers cannot invoke privileged notification trigger functions');
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000003',true);
select test_assert(jsonb_array_length(notification_inbox()->'items')=0,'Unrelated users have an empty inbox');
select test_assert((select count(*) from notifications)=0,'Notification row policies hide other recipients');
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select test_assert((notification_inbox()->>'unreadCount')::integer=0,'An admin flag without MFA does not expose administrative alerts');
select test_assert((select count(*) from notifications)=0,'Admin AAL1 cannot read administrative rows directly');
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select test_assert((notification_inbox()->>'unreadCount')::integer=1,'MFA administrator receives the submitted application event');
select notification_inbox()->'items'->0->>'id' as admin_notice \gset
select test_assert(notification_inbox()->'items'->0->>'href'='/admin','Administrative alerts link only to the protected queue');
select test_assert((notification_inbox()->'items'->0->>'adminScoped')::boolean,'Administrative alerts carry protected scope');
select test_assert(position('Notification test charging space' in (notification_inbox()->'items'->0->>'body'))=0,'Administrative previews do not copy private application details');
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000004',true);
select test_assert((notification_inbox()->>'unreadCount')::integer=1,'Every provisioned administrator receives their own queue alert');
select test_assert((select count(*) from notifications where recipient_id='20000000-0000-4000-a000-000000000002')=0,'Administrators cannot read another administrator inbox');
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select test_denied(format($q$select mark_notification_read('%s')$q$,:'admin_notice'),'Admin AAL1 cannot acknowledge protected administrative messages');
select test_assert((mark_all_notifications_read(clock_timestamp())->>'updatedCount')::integer=0,'Admin AAL1 cannot batch-acknowledge protected alerts');
select test_assert(jsonb_array_length(export_account()->'notifications')=0,'Account export cannot bypass administrative MFA');
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select prelaunch_action('review_application',jsonb_build_object('id',:'app','expectedRevision',(prelaunch_application(:'app')->>'revision')::integer,'expectedSubmissionVersion',(prelaunch_application(:'app')->>'submissionVersion')::integer,'status','changes_requested','reason','Please clarify the supplied cable type.'));
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000001',true);
select test_assert(notification_inbox()->'items'->0->>'kind'='application_changes_requested','Review feedback creates the host change-request alert');
select test_assert(notification_inbox()->'items'->0->>'href'='/host/listings/'||:'app'||'/edit','Owner alerts link to that host application');
select test_assert(not (notification_inbox()->'items'->0->>'adminScoped')::boolean,'Owner outcomes remain available without administrator MFA');
select test_denied(format($q$select mark_notification_read('%s')$q$,:'admin_notice'),'A host cannot acknowledge an administrator message by guessing its UUID');
select test_assert((notification_inbox()->>'unreadCount')::integer=1,'The host review produces exactly one outcome notification');
select prelaunch_action('save_application',jsonb_build_object('id',:'app','details',jsonb_build_object('access','The host supplies the approved connector and will meet the driver at entry.')));
select prelaunch_action('submit_application',jsonb_build_object('id',:'app'));
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000002',true);
select test_assert((select count(*) from notifications where kind='application_submitted')=2,'A new application revision produces a new administrator alert');
select prelaunch_action('review_application',jsonb_build_object('id',:'app','expectedRevision',(prelaunch_application(:'app')->>'revision')::integer,'expectedSubmissionVersion',(prelaunch_application(:'app')->>'submissionVersion')::integer,'status','approved','reason','Reviewed for prelaunch publication.'));
select test_domain_error(format('select prelaunch_action(%L,%L::jsonb)','review_application',jsonb_build_object('id',:'app','status','approved','reason','Repeated review request','expectedRevision',(prelaunch_application(:'app')->>'revision')::integer,'expectedSubmissionVersion',(prelaunch_application(:'app')->>'submissionVersion')::integer)::text),'Retrying a processed review is rejected without another event');
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000001',true);
select test_assert(notification_inbox()->'items'->0->>'kind'='application_approved','Approval creates a host outcome notification');
select prelaunch_action('save_application',jsonb_build_object('id',:'app','details',jsonb_build_object('access','A new revision requests another review of host entry arrangements.')));
select prelaunch_action('submit_application',jsonb_build_object('id',:'app'));
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000002',true);
select prelaunch_action('review_application',jsonb_build_object('id',:'app','expectedRevision',(prelaunch_application(:'app')->>'revision')::integer,'expectedSubmissionVersion',(prelaunch_application(:'app')->>'submissionVersion')::integer,'status','rejected','reason','Facility authorization requires clarification.'));
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000001',true);
select test_assert(notification_inbox()->'items'->0->>'kind'='application_rejected','A rejected revision creates a host outcome notification');
reset role;
update notifications set created_at='2026-01-01T00:00:00Z' where recipient_id='20000000-0000-4000-a000-000000000001';
set local role authenticated;select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000001',true);
select notification_inbox(1) as page1 \gset
select test_assert(jsonb_array_length(:'page1'::jsonb->'items')=1,'Inbox pagination honors the requested page size');
select test_assert(:'page1'::jsonb->'nextCursor' is not null and :'page1'::jsonb->'nextCursor'<>'null'::jsonb,'Inbox provides a cursor when more messages remain');
select notification_inbox(1,(:'page1'::jsonb->'nextCursor'->>'createdAt')::timestamptz,(:'page1'::jsonb->'nextCursor'->>'id')::uuid) as page2 \gset
select test_assert(:'page1'::jsonb->'items'->0->>'id'<>:'page2'::jsonb->'items'->0->>'id','UUID cursor ordering prevents duplicates when timestamps tie');
select notification_inbox(1,(:'page2'::jsonb->'nextCursor'->>'createdAt')::timestamptz,(:'page2'::jsonb->'nextCursor'->>'id')::uuid) as page3 \gset
select test_assert(:'page3'::jsonb->'nextCursor'='null'::jsonb,'The final inbox page has no continuation cursor');
select test_assert(jsonb_array_length(notification_inbox(1000)->'items')=3,'Oversized page requests return only authorized messages');
select test_failure('select notification_inbox(20,clock_timestamp(),null)','Incomplete cursor pairs are rejected');
select :'page1'::jsonb->'items'->0->>'id' as owner_notice \gset
select test_assert((mark_notification_read(:'owner_notice')->>'updatedCount')::integer=1,'A recipient can mark their message read');
select read_at as first_read from notifications where id=:'owner_notice' \gset
select test_assert((mark_notification_read(:'owner_notice')->>'updatedCount')::integer=0,'Read acknowledgments are idempotent');
select test_assert((select read_at=:'first_read'::timestamptz from notifications where id=:'owner_notice'),'Repeated acknowledgments preserve the original read timestamp');
select test_assert((notification_inbox()->>'unreadCount')::integer=2,'Unread count reflects acknowledged messages');
select notification_inbox()->>'cutoff' as inbox_cutoff \gset
select prelaunch_action('privacy_request','{"kind":"deletion","reason":"Please remove my local test account"}')->>'id' as privacy \gset
select prelaunch_action('privacy_request','{"kind":"deletion","reason":"Clarifying the same pending request"}');
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000002',true);
select test_assert((select count(*) from notifications where kind='privacy_requested')=1,'Updating an existing pending privacy request does not resend the admin alert');
select prelaunch_action('review_privacy_request',jsonb_build_object('id',:'privacy','status','fulfilled','reason','Verified request processed in this disposable fixture.'));
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000001',true);
select test_assert(notification_inbox()->'items'->0->>'kind'='privacy_fulfilled','Privacy processing notifies the requesting account');
select test_assert((mark_all_notifications_read(:'inbox_cutoff'::timestamptz)->>'updatedCount')::integer=2,'Batch acknowledgment marks only messages that existed at the inbox cutoff');
select test_assert((notification_inbox()->>'unreadCount')::integer=1,'Messages created after the inbox cutoff remain unread');
select prelaunch_action('privacy_request','{"kind":"export","reason":"Please review the export request"}')->>'id' as privacy2 \gset
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000002',true);
select prelaunch_action('review_privacy_request',jsonb_build_object('id',:'privacy2','status','rejected','reason','Please clarify the requested export scope.'));
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000001',true);
select test_assert(notification_inbox()->'items'->0->>'kind'='privacy_rejected','Rejected privacy outcomes create an account alert');
select test_assert(jsonb_array_length(export_account()->'notifications')=5,'Account export contains the caller notification records');
reset role;update profiles set is_admin=false where id='20000000-0000-4000-a000-000000000002';
set local role authenticated;select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000002',true);
select test_assert((notification_inbox()->>'unreadCount')::integer=0,'Removing administrator privileges immediately hides old administrative alerts');
select test_denied(format($q$select mark_notification_read('%s')$q$,:'admin_notice'),'A revoked administrator cannot acknowledge old queue alerts');
select test_assert((mark_all_notifications_read(clock_timestamp())->>'updatedCount')::integer=0,'A revoked administrator cannot batch-change protected messages');
select test_assert(jsonb_array_length(export_account()->'notifications')=0,'Revoked administrators cannot export protected notification previews');
select test_assert((select count(*) from notifications)=0,'Row-level policy remains protective after privilege removal');
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000004',true);
select notification_inbox()->>'unreadCount' as before_resubmit \gset
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000001',true);
select prelaunch_action('submit_application',jsonb_build_object('id',:'app'));
select test_domain_error(format($q$select prelaunch_action('submit_application','{"id":"%s"}')$q$,:'app'),'A repeated submit callback cannot emit another event');
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000004',true);
select test_assert((notification_inbox()->>'unreadCount')::integer=:'before_resubmit'::integer+1,'A genuine resubmission without a draft edit still notifies administrators');
select prelaunch_action('review_application',jsonb_build_object('id',:'app','expectedRevision',(prelaunch_application(:'app')->>'revision')::integer,'expectedSubmissionVersion',(prelaunch_application(:'app')->>'submissionVersion')::integer,'status','changes_requested','reason','Please revise the authorization details.'));
select notification_inbox()->>'unreadCount' as before_same_revision \gset
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000001',true);
select prelaunch_action('submit_application',jsonb_build_object('id',:'app'));
select set_config('request.jwt.claim.sub','20000000-0000-4000-a000-000000000004',true);
select test_assert((notification_inbox()->>'unreadCount')::integer=:'before_same_revision'::integer+1,'Distinct submission events are delivered even when the revision number is unchanged');
reset role;
select test_assert((select rowsecurity from pg_tables where schemaname='public' and tablename='notifications'),'Notifications have row-level security enabled');
rollback;
