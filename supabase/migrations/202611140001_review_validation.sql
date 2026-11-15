-- Audit A03/A04/A10: review exactly the submitted version shown to an admin,
-- and validate draft/publication schedules with the same minute-based contract.
alter table public.availability_schedules
 drop constraint availability_schedules_opens_minute_check,
 drop constraint availability_schedules_closes_minute_check;
alter table public.availability_schedules
 add constraint availability_schedules_opens_minute_check check(opens_minute between 0 and 1439),
 add constraint availability_schedules_closes_minute_check check(closes_minute between 1 and 1440);

alter table public.host_applications add column submission_version integer not null default 0 check(submission_version>=0);
-- Do not rewrite historical revisions, reviews, financial records or notifications.
update public.host_applications set submission_version=1 where submitted_at is not null or status='submitted';
create function public.advance_application_submission() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 if tg_op='INSERT' then
  -- New application rows normally start as drafts. Keep operator/test imports
  -- of submitted rows reviewable without accepting a caller-supplied version.
  new.submission_version:=case when new.status='submitted' then 1 else 0 end;
  if new.status='submitted' then new.submitted_at:=clock_timestamp();end if;
 elsif new.status='submitted' and old.status<>'submitted' then
  if old.submission_version=2147483647 then raise exception 'Submission version limit reached';end if;
  new.submission_version:=old.submission_version+1;
  new.submitted_at:=clock_timestamp();
 else
  new.submission_version:=old.submission_version;
 end if;
 return new;
end;$$;
create trigger application_submission_version before insert or update on public.host_applications
 for each row execute function public.advance_application_submission();
revoke all on function public.advance_application_submission() from public,anon,authenticated,service_role;

create or replace function public.validate_application_details(v jsonb,complete boolean default false)
returns void language plpgsql security definer set search_path=public,pg_temp as $$
declare k text;n numeric;s jsonb;item jsonb;d integer;o integer;c integer;seen integer[]:='{}';photo_keys text[]:='{}';
begin
 if v is null or jsonb_typeof(v) is distinct from 'object' or octet_length(v::text)>65536 then
  raise exception 'Invalid application details';
 end if;
 if complete is null then raise exception 'Choose a validation mode';end if;
 for k in select jsonb_object_keys(v) loop
  if k not in ('name','city','area','lat','lng','connector','power','current','vehicles','price','duration','opens','closes','description','access','amenities','image','manualApproval','residential','authorized','schedules','photos') then
   raise exception 'Unknown application field: %',k;
  end if;
 end loop;
 foreach k in array array['name','city','area','description','access'] loop
  if v?k then
   if jsonb_typeof(v->k) is distinct from 'string' or length(v->>k)>(case k when 'description' then 2000 when 'access' then 1000 else 100 end) then
    raise exception 'Invalid %',k;
   end if;
  end if;
  if complete and length(trim(coalesce(v->>k,'')))<(case k when 'name' then 4 when 'description' then 20 when 'access' then 10 when 'area' then 3 else 2 end) then
   raise exception 'Complete the % field',k;
  end if;
 end loop;
 if v?'city' and v->>'city'<>'' and v->>'city' not in ('Mumbai','Pune','Bengaluru','Delhi') then
  raise exception 'Choose a supported city';
 end if;
 foreach k in array array['lat','lng','power','price','duration','opens','closes'] loop
  if v?k then
   if jsonb_typeof(v->k) is distinct from 'number' then raise exception 'Invalid %',k;end if;
   n:=(v->>k)::numeric;
   if (k='lat' and n not between 6 and 38) or (k='lng' and n not between 68 and 98)
    or (k='power' and (n<=0 or n>350))
    or (k='price' and (n not between 100 and 1000000 or n<>trunc(n)))
    or (k='duration' and (n not between 30 and 240 or n%30<>0))
    or (k='opens' and (n not between 0 and 23 or n<>trunc(n)))
    or (k='closes' and (n not between 1 and 24 or n<>trunc(n))) then raise exception 'Invalid %',k;end if;
  elsif complete and k in ('lat','lng','power','price','duration') then raise exception 'Complete the % field',k;
  end if;
 end loop;
 if v?'connector' then
  if jsonb_typeof(v->'connector') is distinct from 'string' or v->>'connector' not in ('Type 2','CCS2','LECCS') then raise exception 'Invalid connector';end if;
 end if;
 if v?'current' then
  if jsonb_typeof(v->'current') is distinct from 'string' or v->>'current' not in ('AC','DC') then raise exception 'Invalid current type';end if;
 end if;
 if complete and (not v?'connector' or not v?'current' or (v->>'connector'='Type 2')<>(v->>'current'='AC')) then
  raise exception 'Choose a compatible connector and AC/DC type';
 end if;
 if v?'vehicles' then
  if jsonb_typeof(v->'vehicles') is distinct from 'array' then raise exception 'Invalid vehicle categories';end if;
  if jsonb_array_length(v->'vehicles')>2 then raise exception 'Invalid vehicle categories';end if;
  for item in select * from jsonb_array_elements(v->'vehicles') loop
   if jsonb_typeof(item) is distinct from 'string' or item#>>'{}' not in ('car','two-wheeler') then raise exception 'Invalid vehicle categories';end if;
  end loop;
  if (select count(distinct x) from jsonb_array_elements_text(v->'vehicles') x)<>jsonb_array_length(v->'vehicles') then raise exception 'Use each vehicle category once';end if;
 end if;
 if complete and (not v?'vehicles' or jsonb_array_length(v->'vehicles')<1 or (v->>'connector'='LECCS' and v->'vehicles'?'car')) then
  raise exception 'Choose compatible vehicle categories';
 end if;
 foreach k in array array['manualApproval','residential','authorized'] loop
  if v?k and jsonb_typeof(v->k) is distinct from 'boolean' then raise exception 'Invalid %',k;end if;
 end loop;
 if complete and coalesce((v->>'authorized')::boolean,false)=false then raise exception 'Facility authorization is required';end if;
 if v?'amenities' then
  if jsonb_typeof(v->'amenities') is distinct from 'array' then raise exception 'Invalid amenities';end if;
  if jsonb_array_length(v->'amenities')>10 then raise exception 'Invalid amenities';end if;
  for item in select * from jsonb_array_elements(v->'amenities') loop
   if jsonb_typeof(item) is distinct from 'string' or length(item#>>'{}') not between 1 and 40 then raise exception 'Invalid amenities';end if;
  end loop;
 end if;
 if v?'image' then
  if jsonb_typeof(v->'image') is distinct from 'string' or length(v->>'image')>2048 or v->>'image' !~ '^(/images/|https://)' then raise exception 'Invalid image reference';end if;
 end if;
 if v?'photos' then
  if jsonb_typeof(v->'photos') is distinct from 'array' then raise exception 'Use up to six photos';end if;
  if jsonb_array_length(v->'photos')>6 then raise exception 'Use up to six photos';end if;
  for item in select * from jsonb_array_elements(v->'photos') loop
   if jsonb_typeof(item) is distinct from 'object' then raise exception 'Invalid photo key';end if;
   if jsonb_typeof(item->'key') is distinct from 'string' or item->>'key' !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$' then raise exception 'Invalid photo key';end if;
   if exists(select 1 from jsonb_object_keys(item) field where field<>'key') then raise exception 'Only storage keys belong in photo references';end if;
   if item->>'key'=any(photo_keys) then raise exception 'Use each photo once';end if;
   photo_keys:=array_append(photo_keys,item->>'key');
  end loop;
 end if;
 if complete and (not v?'photos' or jsonb_array_length(v->'photos')<1) then raise exception 'Add at least one charger photo';end if;
 if v?'schedules' then
  if jsonb_typeof(v->'schedules') is distinct from 'array' then raise exception 'Invalid weekly schedule';end if;
  if jsonb_array_length(v->'schedules')>7 then raise exception 'Invalid weekly schedule';end if;
  for s in select * from jsonb_array_elements(v->'schedules') loop
   if jsonb_typeof(s) is distinct from 'object' then raise exception 'Invalid weekly schedule';end if;
   if jsonb_typeof(s->'day') is distinct from 'number' or jsonb_typeof(s->'opens') is distinct from 'number' or jsonb_typeof(s->'closes') is distinct from 'number'
    or exists(select 1 from jsonb_object_keys(s) field where field not in ('day','opens','closes')) then raise exception 'Invalid weekly schedule';end if;
   -- Check numeric bounds before integer casts, including very large direct-RPC inputs.
   if (s->>'day')::numeric not between 0 and 6 or (s->>'day')::numeric<>trunc((s->>'day')::numeric)
    or (s->>'opens')::numeric not between 0 and 1439 or (s->>'opens')::numeric<>trunc((s->>'opens')::numeric)
    or (s->>'closes')::numeric not between 1 and 1440 or (s->>'closes')::numeric<>trunc((s->>'closes')::numeric) then raise exception 'Invalid weekly schedule';end if;
   d:=(s->>'day')::integer;o:=(s->>'opens')::integer;c:=(s->>'closes')::integer;
   if d=any(seen) or c<=o then raise exception 'Invalid weekly schedule';end if;
   if complete and c-o<(v->>'duration')::integer then raise exception 'Each open day must fit a full charging slot';end if;
   seen:=array_append(seen,d);
  end loop;
 end if;
 if complete and (not v?'schedules' or jsonb_array_length(v->'schedules')<1) then raise exception 'Add at least one open day';end if;
end;$$;

-- Only this public entrypoint can review. The retained implementation remains
-- private so callers cannot bypass version comparisons through the old name.
alter function public.prelaunch_action(text,jsonb) rename to prelaunch_action_before_review_validation;
revoke all on function public.prelaunch_action_before_review_validation(text,jsonb) from public,anon,authenticated,service_role;
create function public.prelaunch_action(action_name text,payload jsonb) returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare a public.host_applications;expected_revision integer;expected_submission integer;
begin
 if action_name is distinct from 'review_application' then
  return public.prelaunch_action_before_review_validation(action_name,payload);
 end if;
 if not public.is_admin() then raise exception 'Administrator MFA required' using errcode='42501';end if;
 if payload is null or jsonb_typeof(payload) is distinct from 'object' or octet_length(payload::text)>8192 then raise exception 'Invalid review request' using errcode='22023';end if;
 if jsonb_typeof(payload->'id') is distinct from 'string'
  or coalesce(payload->>'id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  or exists(select 1 from jsonb_object_keys(payload) field where field not in ('id','status','reason','expectedRevision','expectedSubmissionVersion')) then raise exception 'Invalid review fields' using errcode='22023';end if;
 select * into a from public.host_applications where id=(payload->>'id')::uuid for update;
 if not found then raise exception 'Application not found' using errcode='P0002';end if;
 if a.status<>'submitted' then raise exception 'Only submitted applications can be reviewed';end if;
 if jsonb_typeof(payload->'status') is distinct from 'string' or payload->>'status' not in ('approved','rejected','changes_requested')
  or jsonb_typeof(payload->'reason') is distinct from 'string' or length(trim(payload->>'reason')) not between 10 and 1500 then
  raise exception 'Choose a review decision and explain it in 10 to 1500 characters' using errcode='22023';
 end if;
 if jsonb_typeof(payload->'expectedRevision') is distinct from 'number' or jsonb_typeof(payload->'expectedSubmissionVersion') is distinct from 'number' then
  raise exception 'Refresh the application before reviewing it' using errcode='22023';
 end if;
 if (payload->>'expectedRevision')::numeric not between 1 and 2147483647 or (payload->>'expectedRevision')::numeric<>trunc((payload->>'expectedRevision')::numeric)
  or (payload->>'expectedSubmissionVersion')::numeric not between 1 and 2147483647 or (payload->>'expectedSubmissionVersion')::numeric<>trunc((payload->>'expectedSubmissionVersion')::numeric) then
  raise exception 'Refresh the application before reviewing it' using errcode='22023';
 end if;
 expected_revision:=(payload->>'expectedRevision')::integer;expected_submission:=(payload->>'expectedSubmissionVersion')::integer;
 if a.revision<>expected_revision or a.submission_version<>expected_submission then
  raise exception 'Application changed. Refresh and review the current submission before deciding.' using errcode='40001';
 end if;
 return public.prelaunch_action_before_review_validation(action_name,payload);
end;$$;
revoke all on function public.prelaunch_action(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.prelaunch_action(text,jsonb) to authenticated;
create or replace function public.application_json(a public.host_applications) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('id',a.id,'ownerId',a.owner_id,'listingId',a.listing_id,'status',a.status,'details',a.details,'reviewReason',a.review_reason,'revision',a.revision,'submissionVersion',a.submission_version,'createdAt',a.created_at,'updatedAt',a.updated_at,'submittedAt',a.submitted_at,
  'publication',jsonb_build_object('hostPaused',coalesce(p.host_paused,false),'adminSuspended',coalesce(p.admin_suspended,false),'publicVisible',public.is_listing_public(a.listing_id),'moderationReason',coalesce(p.moderation_reason,''),'version',coalesce(p.version,1),'updatedAt',coalesce(p.updated_at,a.created_at)))
 from (select 1) x left join public.listing_publications p on p.application_id=a.id
$$;
