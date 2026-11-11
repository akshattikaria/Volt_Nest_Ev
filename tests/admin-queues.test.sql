\set ON_ERROR_STOP on
begin;
create function public.test_assert(ok boolean,label text) returns void language plpgsql as $$begin if ok is not true then raise exception 'FAIL: %',label;end if;raise notice 'PASS: %',label;end;$$;
create function public.test_denied(query text,label text) returns void language plpgsql as $$begin begin execute query;exception when insufficient_privilege then raise notice 'PASS: %',label;return;end;raise exception 'FAIL: expected denial: %',label;end;$$;
create function public.test_invalid(query text,label text) returns void language plpgsql as $$begin begin execute query;exception when invalid_parameter_value then raise notice 'PASS: %',label;return;end;raise exception 'FAIL: expected invalid query: %',label;end;$$;
grant execute on function public.test_assert(boolean,text),public.test_denied(text,text),public.test_invalid(text,text) to anon,authenticated,service_role;

-- More than one page in every independent queue; no production seed or customer data.
insert into auth.users(id,email,raw_user_meta_data)
 select ('30000000-0000-4000-a000-'||lpad(i::text,12,'0'))::uuid,
  'queue-person-'||lpad(i::text,2,'0')||'@test.invalid',
  jsonb_build_object('display_name','Queue person '||lpad(i::text,2,'0')) from generate_series(1,48) i;
update profiles set is_admin=true where id='30000000-0000-4000-a000-000000000048';
insert into host_applications(id,owner_id,status,details,updated_at)
 select ('31000000-0000-4000-a000-'||lpad(i::text,12,'0'))::uuid,
  ('30000000-0000-4000-a000-'||lpad(i::text,12,'0'))::uuid,
  case when i%2=0 then 'draft' else 'submitted' end,
  jsonb_build_object('name','Queue fixture '||lpad(i::text,2,'0'),'city',case when i%2=0 then 'Pune' else 'Mumbai' end),
  '2026-01-01T00:00:00Z' from generate_series(1,27) i;
insert into privacy_requests(id,user_id,kind,status,reason,resolution,created_at)
 select ('32000000-0000-4000-a000-'||lpad(i::text,12,'0'))::uuid,
  ('30000000-0000-4000-a000-'||lpad(i::text,12,'0'))::uuid,
  case when i%2=0 then 'export' else 'deletion' end,
  case when i<=30 then 'pending' else 'fulfilled' end,
  'Disposable fixture request '||i,case when i>30 then 'Processed in disposable fixture' else '' end,
  '2026-01-01T00:00:00Z' from generate_series(1,45) i;
insert into waitlist(id,email,city,interest,vehicle,created_at)
 select ('33000000-0000-4000-a000-'||lpad(i::text,12,'0'))::uuid,
  'queue-'||lpad(i::text,2,'0')||'@test.invalid',case when i%2=0 then 'Pune' else 'Mumbai' end,
  case when i%3=0 then 'host' else 'driver' end,'car','2026-01-01T00:00:00Z' from generate_series(1,43) i;

set local role anon;select set_config('request.jwt.claim.sub','',true);
select test_denied($q$select prelaunch_admin_queue('applications')$q$,'Anonymous callers cannot inspect application queue');
select test_denied($q$select prelaunch_admin_queue('privacy')$q$,'Anonymous callers cannot inspect privacy queue');
select test_denied($q$select prelaunch_admin_queue('waitlist')$q$,'Anonymous callers cannot inspect waitlist queue');
set local role authenticated;select set_config('request.jwt.claim.sub','30000000-0000-4000-a000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select test_denied($q$select prelaunch_admin_queue('applications')$q$,'Application owners cannot read the administrator queue');
select test_denied($q$select prelaunch_admin_queue('privacy')$q$,'Privacy request owners cannot read the administrator queue');
select test_denied($q$select prelaunch_admin_queue('waitlist')$q$,'Ordinary members cannot read lead emails');
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select test_denied($q$select prelaunch_admin_queue('applications')$q$,'MFA alone does not grant application administration');
select test_denied($q$select prelaunch_admin_queue('privacy')$q$,'MFA alone does not grant privacy administration');
select test_denied($q$select prelaunch_admin_queue('waitlist')$q$,'MFA alone does not grant waitlist administration');
select test_assert(jsonb_array_length(prelaunch_dashboard()->'privacyRequests')=1,'Ordinary own-account privacy history remains available through legacy dashboard');
select test_assert(jsonb_array_length(prelaunch_dashboard()->'applications')=1,'Ordinary own application history remains isolated');
select set_config('request.jwt.claim.sub','30000000-0000-4000-a000-000000000048',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select test_denied($q$select prelaunch_admin_queue('applications')$q$,'Administrator application queue requires AAL2');
select test_denied($q$select prelaunch_admin_queue('privacy')$q$,'Administrator privacy queue requires AAL2');
select test_denied($q$select prelaunch_admin_queue('waitlist')$q$,'Administrator lead queue requires AAL2');
select set_config('request.jwt.claims','{"aal":"aal2"}',true);

select prelaunch_admin_queue('applications',1,20) as apps1 \gset
select prelaunch_admin_queue('applications',2,20) as apps2 \gset
select prelaunch_admin_queue('privacy',1,20) as privacy1 \gset
select prelaunch_admin_queue('privacy',2,20) as privacy2 \gset
select prelaunch_admin_queue('privacy',3,20) as privacy3 \gset
select prelaunch_admin_queue('waitlist',1,20) as leads1 \gset
select prelaunch_admin_queue('waitlist',2,20) as leads2 \gset
select prelaunch_admin_queue('waitlist',3,20) as leads3 \gset
select test_assert((:'apps1'::jsonb->'pagination'->>'total')::integer=27,'Applications expose their own full count');
select test_assert(jsonb_array_length(:'apps1'::jsonb->'items')=20 and jsonb_array_length(:'apps2'::jsonb->'items')=7,'Applications beyond the first page are reachable');
select test_assert((:'privacy1'::jsonb->'pagination'->>'total')::integer=45,'Privacy requests count independently of applications');
select test_assert(jsonb_array_length(:'privacy1'::jsonb->'items')=20 and jsonb_array_length(:'privacy2'::jsonb->'items')=20 and jsonb_array_length(:'privacy3'::jsonb->'items')=5,'Privacy page three remains reachable when there are only two application pages');
select test_assert((:'leads1'::jsonb->'pagination'->>'total')::integer=43,'Waitlist has its own count');
select test_assert(jsonb_array_length(:'leads1'::jsonb->'items')=20 and jsonb_array_length(:'leads2'::jsonb->'items')=20 and jsonb_array_length(:'leads3'::jsonb->'items')=3,'Waitlist pagination does not stop at the application count');
select test_assert(not exists(select 1 from jsonb_array_elements(:'apps1'::jsonb->'items') a join jsonb_array_elements(:'apps2'::jsonb->'items') b on a->>'id'=b->>'id'),'Application pages do not repeat rows with tied timestamps');
select test_assert(not exists(select 1 from jsonb_array_elements(:'privacy1'::jsonb->'items') a join jsonb_array_elements(:'privacy2'::jsonb->'items') b on a->>'id'=b->>'id'),'Privacy pages use a deterministic UUID tie breaker');
select test_assert(not exists(select 1 from jsonb_array_elements(:'leads1'::jsonb->'items') a join jsonb_array_elements(:'leads2'::jsonb->'items') b on a->>'id'=b->>'id'),'Waitlist pages use a deterministic UUID tie breaker');
select test_assert(:'apps1'::jsonb->'items'->0->>'id'='31000000-0000-4000-a000-000000000001','Application ordering is stable when update timestamps tie');
select test_assert(:'privacy3'::jsonb->'items'->0->>'id'='32000000-0000-4000-a000-000000000041','Privacy page offset is independent and deterministic');
select test_assert(:'leads3'::jsonb->'items'->0->>'id'='33000000-0000-4000-a000-000000000041','Waitlist page offset is independent and deterministic');

select test_assert((prelaunch_admin_queue('applications',1,20,'','submitted')->'pagination'->>'total')::integer=14,'Application status filters report the filtered total');
select test_assert((prelaunch_admin_queue('applications',1,20,'pUnE','draft')->'pagination'->>'total')::integer=13,'Application text and status filters compose case insensitively');
select test_assert((prelaunch_admin_queue('applications',1,20,'  queue fixture 02  ')->'pagination'->>'total')::integer=1,'Application search trims surrounding whitespace');
select test_assert((prelaunch_admin_queue('applications',1,20,'%')->'pagination'->>'total')::integer=0,'Search treats wildcard characters as literal text');
select test_assert((prelaunch_admin_queue('privacy',1,20,'','pending')->'pagination'->>'total')::integer=30,'Privacy pending status has an independent count');
select test_assert((prelaunch_admin_queue('privacy',1,20,'','fulfilled')->'pagination'->>'total')::integer=15,'Processed privacy requests remain inspectable');
select test_assert((prelaunch_admin_queue('privacy',1,20,'Queue person 01')->'pagination'->>'total')::integer=1,'Privacy search can find a requester by profile name');
select test_assert((prelaunch_admin_queue('privacy',1,20,'queue-person-02@test.invalid')->'pagination'->>'total')::integer=1,'Privacy search can find a requester by verified email');
select test_assert((prelaunch_admin_queue('privacy',1,20,'export')->'pagination'->>'total')::integer=22,'Privacy search can filter by request type');
select test_assert(prelaunch_admin_queue('privacy',1,20,'','fulfilled')->'items'->0->>'resolution'='Processed in disposable fixture','Privacy outcome is distinct from the original request note');
select test_assert((prelaunch_admin_queue('waitlist',1,20,'PUNE')->'pagination'->>'total')::integer=21,'Waitlist city search reports its own filtered count');
select test_assert((prelaunch_admin_queue('waitlist',1,20,'queue-01@test.invalid')->'pagination'->>'total')::integer=1,'Waitlist email search finds the intended entry');
select test_assert((prelaunch_admin_queue('waitlist',1,20,'host')->'pagination'->>'total')::integer=14,'Waitlist can be searched by interest');
select test_assert((prelaunch_admin_queue('applications',10000,20)->'pagination'->>'page')::integer=2,'Stale application pages clamp to the last available page');
select test_assert((prelaunch_admin_queue('privacy',10000,20)->'pagination'->>'page')::integer=3,'Stale privacy pages clamp independently');
select test_assert((prelaunch_admin_queue('waitlist',10000,20)->'pagination'->>'page')::integer=3,'Stale waitlist pages clamp independently');
select test_assert((prelaunch_admin_queue('privacy',10000,20,'no matching fixture')->'pagination'->>'page')::integer=1,'An empty filtered queue returns page one');
select test_assert(jsonb_array_length(prelaunch_admin_queue('privacy',3,7)->'items')=7,'Queue page size is configurable without changing another queue');
select test_assert((prelaunch_admin_queue('applications')->'pagination'->>'pageSize')::integer=20,'One queue request never changes another queue page size');

select test_invalid($q$select prelaunch_admin_queue('unknown')$q$,'Unknown queue names are rejected');
select test_invalid($q$select prelaunch_admin_queue(null)$q$,'Null queue names are rejected');
select test_invalid($q$select prelaunch_admin_queue('privacy',0)$q$,'Nonpositive pages are rejected');
select test_invalid($q$select prelaunch_admin_queue('privacy',10001)$q$,'Unbounded page offsets are rejected');
select test_invalid($q$select prelaunch_admin_queue('privacy',null)$q$,'Null page numbers are rejected');
select test_invalid($q$select prelaunch_admin_queue('privacy',1,0)$q$,'Zero queue page sizes are rejected');
select test_invalid($q$select prelaunch_admin_queue('privacy',1,51)$q$,'Queue page sizes above fifty are rejected');
select test_invalid($q$select prelaunch_admin_queue('privacy',1,null)$q$,'Null queue page sizes are rejected');
select test_invalid($q$select prelaunch_admin_queue('privacy',1,20,repeat('x',101))$q$,'Oversized queue searches are rejected');
select test_invalid($q$select prelaunch_admin_queue('privacy',1,20,null)$q$,'Null queue searches are rejected');
select test_invalid($q$select prelaunch_admin_queue('privacy',1,20,'',null)$q$,'Null queue status is rejected');
select test_invalid($q$select prelaunch_admin_queue('applications',1,20,'','pending')$q$,'Privacy statuses cannot be used as application filters');
select test_invalid($q$select prelaunch_admin_queue('privacy',1,20,'','approved')$q$,'Application statuses cannot be used as privacy filters');
select test_invalid($q$select prelaunch_admin_queue('waitlist',1,20,'','pending')$q$,'Waitlist cannot accept a misleading status filter');

reset role;update profiles set is_admin=false where id='30000000-0000-4000-a000-000000000048';
set local role authenticated;select set_config('request.jwt.claim.sub','30000000-0000-4000-a000-000000000048',true);
select test_denied($q$select prelaunch_admin_queue('applications')$q$,'Revoking administrator status immediately closes application access');
select test_denied($q$select prelaunch_admin_queue('privacy')$q$,'Revoking administrator status immediately closes privacy access');
select test_denied($q$select prelaunch_admin_queue('waitlist')$q$,'Revoking administrator status immediately closes lead access');
reset role;
select test_assert(not has_function_privilege('anon','public.prelaunch_admin_queue(text,integer,integer,text,text)','EXECUTE'),'Anonymous execute grant is absent');
select test_assert(not has_function_privilege('service_role','public.prelaunch_admin_queue(text,integer,integer,text,text)','EXECUTE'),'Admin queue does not depend on a privileged service-role client');
rollback;
