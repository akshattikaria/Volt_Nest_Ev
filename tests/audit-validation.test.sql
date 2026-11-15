\set ON_ERROR_STOP on
begin;
create function public.test_assert(ok boolean,label text) returns void language plpgsql as $$
begin if ok is not true then raise exception 'FAIL: %',label;end if;raise notice 'PASS: %',label;end;$$;
create function public.test_raises(query text,expected_code text,label text) returns void language plpgsql as $$
begin
 begin execute query;
 exception when others then
  if sqlstate=expected_code then raise notice 'PASS: %',label;return;end if;
  raise exception 'FAIL: % (wanted %, got %: %)',label,expected_code,sqlstate,sqlerrm;
 end;
 raise exception 'FAIL: expected rejection: %',label;
end;$$;
grant execute on function public.test_assert(boolean,text),public.test_raises(text,text,text) to anon,authenticated,service_role;

insert into auth.users(id,email,raw_user_meta_data) values
 ('60000000-0000-4000-a000-000000000001','review-host@example.invalid','{"display_name":"Review host"}'),
 ('60000000-0000-4000-a000-000000000002','review-admin@example.invalid','{"display_name":"Review administrator"}'),
 ('60000000-0000-4000-a000-000000000003','review-other@example.invalid','{"display_name":"Unrelated member"}');
update profiles set is_admin=true where id='60000000-0000-4000-a000-000000000002';
insert into storage.objects(bucket_id,name) values
 ('charger-drafts','60000000-0000-4000-a000-000000000001/61000000-0000-4000-a000-000000000001.webp');
select '{"name":"Originally reviewed facility","city":"Pune","area":"Test district","lat":18.52,"lng":73.85,"connector":"Type 2","current":"AC","power":7.4,"vehicles":["car"],"price":80000,"duration":30,"description":"Authorized fictional facility used only in disposable audit regression tests.","access":"Meet the test host at the designated entrance.","amenities":[],"manualApproval":false,"residential":true,"authorized":true,"schedules":[{"day":1,"opens":0,"closes":30},{"day":2,"opens":1410,"closes":1440}],"photos":[{"key":"60000000-0000-4000-a000-000000000001/61000000-0000-4000-a000-000000000001.webp"}]}'::jsonb as details \gset

set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-4000-a000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select prelaunch_action('save_application',jsonb_build_object('details',:'details'::jsonb)) as draft \gset
select :'draft'::jsonb->>'id' as app \gset
select test_assert((:'draft'::jsonb->>'submissionVersion')::integer=0,'A draft starts with no submitted version');
select prelaunch_action('submit_application',jsonb_build_object('id',:'app')) as first_submission \gset
select test_assert((:'first_submission'::jsonb->>'submissionVersion')::integer=1,'First submission receives a server-controlled version');
select jsonb_build_object('id',:'app','status','approved','reason','Reviewed the first displayed submission.',
 'expectedRevision',(:'first_submission'::jsonb->>'revision')::integer,
 'expectedSubmissionVersion',(:'first_submission'::jsonb->>'submissionVersion')::integer) as stale_first \gset
select test_raises(format('select prelaunch_action(%L,%L::jsonb)','review_application',:'stale_first'),'42501','Application owner cannot approve even with valid versions');
select test_raises(format('update host_applications set submission_version=99 where id=%L',:'app'),'42501','Owners cannot forge the stored submission version');

select set_config('request.jwt.claim.sub','60000000-0000-4000-a000-000000000003',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select test_raises(format('select prelaunch_action(%L,%L::jsonb)','review_application',:'stale_first'),'42501','Unrelated MFA member cannot approve a submission');
select set_config('request.jwt.claim.sub','60000000-0000-4000-a000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select test_raises(format('select prelaunch_action(%L,%L::jsonb)','review_application',:'stale_first'),'42501','Administrator without AAL2 cannot use versioned approval');
select set_config('request.jwt.claims','{"aal":"aal2"}',true);

select test_raises(format('select prelaunch_action_before_review_validation(%L,%L::jsonb)','review_application',:'stale_first'),'42501','Administrator cannot bypass version checks through the retained wrapper');
select test_raises(format('select prelaunch_action_before_publication(%L,%L::jsonb)','review_application',:'stale_first'),'42501','Original application implementation remains private');
select test_raises(format('select prelaunch_action(%L,%L::jsonb)','review_application',(:'stale_first'::jsonb-'expectedRevision')::text),'22023','Review must include the displayed revision');
select test_raises(format('select prelaunch_action(%L,%L::jsonb)','review_application',(:'stale_first'::jsonb-'expectedSubmissionVersion')::text),'22023','Review must include the displayed submission version');
select test_raises(format('select prelaunch_action(%L,%L::jsonb)','review_application',(:'stale_first'::jsonb||'{"expectedSubmissionVersion":"1"}'::jsonb)::text),'22023','Review versions are numeric, without coercion');
select test_raises(format('select prelaunch_action(%L,%L::jsonb)','review_application',(:'stale_first'::jsonb||'{"expectedRevision":2147483648}'::jsonb)::text),'22023','Review versions are bounded before integer casting');
select test_raises(format('select prelaunch_action(%L,%L::jsonb)','review_application',(:'stale_first'::jsonb||'{"expectedRevision":1.5}'::jsonb)::text),'22023','Review versions must be whole numbers');
select test_raises(format('select prelaunch_action(%L,%L::jsonb)','review_application',(:'stale_first'::jsonb||'{"override":true}'::jsonb)::text),'22023','Review rejects undeclared override fields');

select prelaunch_action('review_application',:'stale_first'::jsonb||'{"status":"changes_requested","reason":"Please clarify the facility access."}'::jsonb);
select set_config('request.jwt.claim.sub','60000000-0000-4000-a000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select prelaunch_action('save_application',jsonb_build_object('id',:'app','details',jsonb_build_object('name','Revised facility not yet reviewed')));
select prelaunch_action('submit_application',jsonb_build_object('id',:'app')) as second_submission \gset
select test_assert((:'second_submission'::jsonb->>'revision')::integer=2 and (:'second_submission'::jsonb->>'submissionVersion')::integer=2,'Editing and resubmitting advances both review identities');
select set_config('request.jwt.claim.sub','60000000-0000-4000-a000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select test_raises(format('select prelaunch_action(%L,%L::jsonb)','review_application',:'stale_first'),'40001','A stale administrator cannot publish the unseen edited revision');
select test_assert(prelaunch_application(:'app')->>'status'='submitted' and prelaunch_application(:'app')->>'listingId' is null,'Rejected stale approval creates no published listing');
select test_assert((select count(*) from application_reviews where application_id=:'app')=3,'Rejected stale approval writes no review-history event');
select jsonb_build_object('id',:'app','status','approved','reason','Reviewed the second displayed submission.',
 'expectedRevision',(:'second_submission'::jsonb->>'revision')::integer,
 'expectedSubmissionVersion',(:'second_submission'::jsonb->>'submissionVersion')::integer) as stale_second \gset
select prelaunch_action('review_application',:'stale_second'::jsonb||'{"status":"changes_requested","reason":"Please confirm the authorization declaration."}'::jsonb);
select set_config('request.jwt.claim.sub','60000000-0000-4000-a000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select prelaunch_action('submit_application',jsonb_build_object('id',:'app')) as third_submission \gset
select test_assert((:'third_submission'::jsonb->>'revision')::integer=2 and (:'third_submission'::jsonb->>'submissionVersion')::integer=3,'Resubmitting unchanged content still advances the submission version');
select set_config('request.jwt.claim.sub','60000000-0000-4000-a000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select test_raises(format('select prelaunch_action(%L,%L::jsonb)','review_application',:'stale_second'),'40001','A stale administrator cannot approve a later unchanged resubmission');
select prelaunch_action('review_application',:'stale_second'::jsonb||jsonb_build_object('expectedSubmissionVersion',3)) as approved \gset
select :'approved'::jsonb->>'listingId' as listing \gset
select test_assert(:'approved'::jsonb->>'status'='approved','Reviewing the current submission succeeds');
select test_assert((select count(*) from application_reviews where application_id=:'app')=6,'Only genuine submissions and valid decisions enter history');
select test_assert((select count(*) from availability_schedules where listing_id=:'listing' and opens_minute=0 and closes_minute=30)=1,'The midnight-to-00:30 schedule survives publication');
select test_assert((select count(*) from availability_schedules where listing_id=:'listing' and opens_minute=1410 and closes_minute=1440)=1,'The 23:30-to-midnight schedule survives publication');
select test_assert(prelaunch_listing(:'listing')->>'name'='Revised facility not yet reviewed','Only the freshly reviewed content is published');

-- Validate nested input at the raw RPC boundary, not merely browser controls.
select set_config('request.jwt.claim.sub','60000000-0000-4000-a000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select test_raises(format('select prelaunch_action(%L,%L::jsonb)','save_application',jsonb_build_object('details',:'details'::jsonb||patch)::text),'P0001',label)
from (values
 ('{"schedules":[{}]}'::jsonb,'Missing schedule fields are rejected before submission'),
 ('{"schedules":[{"day":1,"closes":30}]}'::jsonb,'Missing opening minute is rejected'),
 ('{"schedules":[{"day":1,"opens":0}]}'::jsonb,'Missing closing minute is rejected'),
 ('{"schedules":[{"opens":0,"closes":30}]}'::jsonb,'Missing weekday is rejected'),
 ('{"schedules":[{"day":null,"opens":0,"closes":30}]}'::jsonb,'JSON-null weekday is rejected'),
 ('{"schedules":[{"day":1,"opens":null,"closes":30}]}'::jsonb,'JSON-null opening minute is rejected'),
 ('{"schedules":[{"day":1,"opens":0,"closes":null}]}'::jsonb,'JSON-null closing minute is rejected'),
 ('{"schedules":null}'::jsonb,'Null schedule array is rejected'),
 ('{"schedules":[null]}'::jsonb,'Null schedule entry is rejected'),
 ('{"schedules":["Monday"]}'::jsonb,'Non-object schedule entry is rejected'),
 ('{"schedules":[{"day":"1","opens":0,"closes":30}]}'::jsonb,'String weekday is rejected without numeric coercion'),
 ('{"schedules":[{"day":1.5,"opens":0,"closes":30}]}'::jsonb,'Fractional weekday is rejected'),
 ('{"schedules":[{"day":1,"opens":0.5,"closes":30}]}'::jsonb,'Fractional opening minute is rejected'),
 ('{"schedules":[{"day":1,"opens":0,"closes":30.5}]}'::jsonb,'Fractional closing minute is rejected'),
 ('{"schedules":[{"day":7,"opens":0,"closes":30}]}'::jsonb,'Out-of-range weekday is rejected'),
 ('{"schedules":[{"day":1,"opens":-1,"closes":30}]}'::jsonb,'Negative opening minute is rejected'),
 ('{"schedules":[{"day":1,"opens":1440,"closes":1441}]}'::jsonb,'Out-of-day minutes are rejected'),
 ('{"schedules":[{"day":1,"opens":0,"closes":999999999999999999}]}'::jsonb,'Huge numeric schedule input is rejected before int4 cast'),
 ('{"schedules":[{"day":1,"opens":30,"closes":30}]}'::jsonb,'Zero-width schedule is rejected'),
 ('{"schedules":[{"day":1,"opens":60,"closes":30}]}'::jsonb,'Reversed schedule is rejected'),
 ('{"schedules":[{"day":1,"opens":0,"closes":30},{"day":1,"opens":60,"closes":90}]}'::jsonb,'Duplicate weekdays are rejected'),
 ('{"schedules":[{"day":1,"opens":0,"closes":30,"timezone":"UTC"}]}'::jsonb,'Undeclared schedule properties are rejected'),
 ('{"photos":[{}]}'::jsonb,'Missing photo key is rejected'),
 ('{"photos":[{"key":null}]}'::jsonb,'Null photo key is rejected'),
 ('{"photos":[null]}'::jsonb,'Null photo entry is rejected'),
 ('{"photos":null}'::jsonb,'Null photo array is rejected'),
 ('{"photos":[{"key":"60000000-0000-4000-a000-000000000001/61000000-0000-4000-a000-000000000001.webp","url":"https://untrusted.invalid/"}]}'::jsonb,'Photo references store keys only, not caller URLs'),
 ('{"connector":null}'::jsonb,'Null connector is rejected'),
 ('{"current":null}'::jsonb,'Null current type is rejected'),
 ('{"vehicles":[null]}'::jsonb,'Null vehicle category is rejected'),
 ('{"vehicles":["car","car"]}'::jsonb,'Duplicate vehicle categories are rejected'),
 ('{"amenities":[null]}'::jsonb,'Null amenity is rejected'),
 ('{"authorized":null}'::jsonb,'Null authorization declaration is rejected'),
 ('{"residential":"true"}'::jsonb,'String boolean is rejected'),
 ('{"duration":30.5}'::jsonb,'Fractional slot duration is rejected'),
 ('{"price":80000.5}'::jsonb,'Fractional paise price is rejected')
) invalid(patch,label);
select test_assert((prelaunch_dashboard()->'pagination'->>'total')::integer=1,'Invalid draft attempts create no extra applications');

-- Partial drafts remain useful; full checks happen when the owner submits.
select prelaunch_action('save_application','{"details":{"name":"Partial validation draft"}}')->>'id' as incomplete \gset
select test_raises(format('select prelaunch_action(%L,%L::jsonb)','submit_application',jsonb_build_object('id',:'incomplete')::text),'P0001','Incomplete drafts remain unpublishable');
select prelaunch_action('save_application',jsonb_build_object('id',:'incomplete','replaceDetails',true,'details',:'details'::jsonb||'{"schedules":[{"day":1,"opens":0,"closes":1}]}'::jsonb));
select test_raises(format('select prelaunch_action(%L,%L::jsonb)','submit_application',jsonb_build_object('id',:'incomplete')::text),'P0001','Submitting requires room for a complete slot');
select test_assert(prelaunch_application(:'incomplete')->>'status'='draft','Failed submissions retain draft status');

reset role;
update profiles set is_admin=false where id='60000000-0000-4000-a000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub','60000000-0000-4000-a000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select test_raises(format('select prelaunch_action(%L,%L::jsonb)','review_application',:'stale_second'),'42501','Revoking the administrator flag immediately removes versioned review access');
set local role anon;
select set_config('request.jwt.claim.sub','',true);
select test_raises($q$select prelaunch_action('review_application','{}')$q$,'42501','Anonymous callers cannot execute versioned review');
reset role;
select test_assert(not has_function_privilege('authenticated','public.prelaunch_action_before_review_validation(text,jsonb)','EXECUTE'),'Retained wrapper grants cannot bypass the new review contract');
select test_assert(not has_function_privilege('authenticated','public.prelaunch_action_before_publication(text,jsonb)','EXECUTE'),'Original review implementation remains inaccessible');
select test_assert(not has_function_privilege('service_role','public.prelaunch_action(text,jsonb)','EXECUTE'),'New review RPC adds no service-role workflow bypass');
select test_assert(not has_function_privilege('authenticated','public.advance_application_submission()','EXECUTE'),'Submission counter trigger is not an executable user RPC');
rollback;
