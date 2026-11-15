-- Bounded sanitized uploads. No Storage object is deleted directly in SQL: the
-- trusted server uses Storage's API after obtaining a deletion claim.
create table public.photo_upload_policy (
 id boolean primary key default true check(id),
 account_objects integer not null default 60 check(account_objects between 1 and 1000),
 global_objects integer not null default 500 check(global_objects between 1 and 100000),
 account_bytes bigint not null default 31457280 check(account_bytes>=5242880),
 global_bytes bigint not null default 268435456 check(global_bytes>=5242880),
 account_hourly integer not null default 20 check(account_hourly between 1 and 1000),
 global_hourly integer not null default 100 check(global_hourly between 1 and 10000),
 account_concurrent integer not null default 2 check(account_concurrent between 1 and 10),
 global_concurrent integer not null default 4 check(global_concurrent between 1 and 100)
);
insert into public.photo_upload_policy(id) values(true);
create table public.photo_uploads (
 id uuid primary key default gen_random_uuid(),
 -- Retain cleanup ownership after an account is removed; no cascading orphan loss.
 owner_id uuid not null,
 object_key text not null unique,
 state text not null check(state in ('pending','ready','deleting','deleted')),
 actual_bytes bigint check(actual_bytes between 1 and 5242880),
 legacy boolean not null default false,
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '5 minutes',
 cleanup_after timestamptz not null default now(),
 check(object_key ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}\.webp$'),
 check(split_part(object_key,'/',1)=owner_id::text)
);
create index photo_uploads_owner on public.photo_uploads(owner_id,created_at desc);
create index photo_uploads_cleanup on public.photo_uploads(state,cleanup_after,created_at);
alter table public.photo_upload_policy enable row level security;
alter table public.photo_uploads enable row level security;
revoke all on public.photo_upload_policy,public.photo_uploads from public,anon,authenticated;
-- Existing objects count toward budgets even if a legacy object has an invalid
-- owner prefix. Track canonical historical keys for safe eventual cleanup.
insert into public.photo_uploads(owner_id,object_key,state,legacy,created_at)
 select split_part(o.name,'/',1)::uuid,o.name,'ready',true,coalesce(o.created_at,now())
 from storage.objects o
 where o.bucket_id='charger-drafts'
 and o.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.webp$'
 on conflict(object_key) do nothing;

-- The old direct owner deletion policy permits a race with a new reference.
-- All deletion now goes through a service-only claim plus the Storage API.
drop policy if exists orphan_draft_photo_delete on storage.objects;
create function public.guard_photo_references() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
 -- Match the draft-save advisory lock. A cleanup claim cannot race attachment.
 perform pg_advisory_xact_lock(hashtextextended('prelaunch-user:'||new.owner_id::text,0));
 if exists(select 1 from jsonb_array_elements(coalesce(new.details->'photos','[]')) p
   join photo_uploads u on u.object_key=p->>'key' where u.state<>'ready') then
  raise exception 'This photo is not available. Upload it again.' using errcode='22023';
 end if;
 return new;
end;$$;
create trigger protect_photo_references before insert or update of details on public.host_applications
 for each row execute function public.guard_photo_references();
revoke execute on function public.guard_photo_references() from public,anon,authenticated;

create function public.server_photo_upload(action_name text,payload jsonb default '{}') returns jsonb
language plpgsql security definer set search_path=public,pg_temp as $$
declare
 p photo_upload_policy; u uuid; r photo_uploads; candidate photo_uploads;
 total_count bigint; owner_count bigint; total_bytes bigint; owner_bytes bigint;
 key_value text; size_value bigint; claims jsonb:='[]'; claim_limit integer;
begin
 if payload is null or jsonb_typeof(payload) is distinct from 'object' then raise exception 'Invalid upload request';end if;
 -- Serializes budget calculations, admissions and state changes across instances.
 perform pg_advisory_xact_lock(hashtextextended('photo-upload-budget',0));
 select * into strict p from photo_upload_policy where id=true;
 if action_name='reserve' then
  u:=(payload->>'ownerId')::uuid;
  if u is null or not exists(select 1 from profiles where id=u) then raise exception 'Upload owner unavailable' using errcode='42501';end if;
  if (select count(*) from photo_uploads where not legacy and created_at>now()-interval '1 hour')>=p.global_hourly
   or (select count(*) from photo_uploads where owner_id=u and not legacy and created_at>now()-interval '1 hour')>=p.account_hourly
   or (select count(*) from photo_uploads where state='pending')>=p.global_concurrent
   or (select count(*) from photo_uploads where owner_id=u and state='pending')>=p.account_concurrent then
   return jsonb_build_object('limited',true,'reason','busy');
  end if;
  -- Include ALL existing private bucket objects, including untracked legacy data.
  -- Missing/invalid legacy sizes conservatively consume the full 5 MiB budget.
  with footprint as (
   select o.name as key,coalesce(t.actual_bytes,
    case when o.metadata->>'size' ~ '^[0-9]{1,12}$' then greatest((o.metadata->>'size')::bigint,1) else 5242880 end) as bytes
   from storage.objects o left join photo_uploads t on t.object_key=o.name where o.bucket_id='charger-drafts'
   union all select t.object_key,5242880 from photo_uploads t where t.state in ('pending','deleting')
    and not exists(select 1 from storage.objects o where o.bucket_id='charger-drafts' and o.name=t.object_key)
  ) select count(*),count(*) filter(where split_part(key,'/',1)=u::text),coalesce(sum(bytes),0),coalesce(sum(bytes) filter(where split_part(key,'/',1)=u::text),0)
   into total_count,owner_count,total_bytes,owner_bytes from footprint;
  if total_count>=p.global_objects or owner_count>=p.account_objects or total_bytes+5242880>p.global_bytes or owner_bytes+5242880>p.account_bytes then
   return jsonb_build_object('limited',true,'reason','storage');
  end if;
  key_value:=u::text||'/'||gen_random_uuid()::text||'.webp';
  insert into photo_uploads(owner_id,object_key,state) values(u,key_value,'pending') returning * into r;
  return jsonb_build_object('id',r.id,'key',r.object_key);
 elsif action_name='finish' then
  select * into r from photo_uploads where id=(payload->>'id')::uuid for update;
  if not found or r.state<>'pending' or r.expires_at<=now() then raise exception 'Upload reservation expired' using errcode='22023';end if;
  if jsonb_typeof(payload->'bytes') is distinct from 'number' then raise exception 'Invalid upload size';end if;
  size_value:=(payload->>'bytes')::bigint;
  if size_value not between 1 and 5242880 or (payload->>'bytes')::numeric<>size_value then raise exception 'Invalid upload size';end if;
  if not exists(select 1 from storage.objects where bucket_id='charger-drafts' and name=r.object_key) then raise exception 'Stored photo unavailable';end if;
  update photo_uploads set state='ready',actual_bytes=size_value where id=r.id;
  return jsonb_build_object('key',r.object_key);
 elsif action_name='abandon' then
  select * into r from photo_uploads where id=(payload->>'id')::uuid for update;
  if found and r.state='pending' then
   update photo_uploads set state='deleting',cleanup_after=now()+interval '5 minutes' where id=r.id;
   return jsonb_build_object('id',r.id,'key',r.object_key);
  end if;
  return '{}'::jsonb;
 elsif action_name='claim_cleanup' then
  claim_limit:=least(greatest(coalesce((payload->>'limit')::integer,3),1),10);
  for candidate in select * from photo_uploads t
   where ((state='deleting' and cleanup_after<=now())
    or (state='pending' and expires_at<=now())
    or (state='ready' and created_at<now()-interval '24 hours')
    or (state='deleted' and exists(select 1 from storage.objects o where o.bucket_id='charger-drafts' and o.name=t.object_key)))
   and not exists(select 1 from host_applications a where exists(
    select 1 from jsonb_array_elements(coalesce(a.details->'photos','[]')) ph where ph->>'key'=t.object_key))
   order by created_at,id limit 100 loop
   perform pg_advisory_xact_lock(hashtextextended('prelaunch-user:'||candidate.owner_id::text,0));
   if not exists(select 1 from host_applications a where exists(
    select 1 from jsonb_array_elements(coalesce(a.details->'photos','[]')) ph where ph->>'key'=candidate.object_key)) then
    update photo_uploads set state='deleting',cleanup_after=now()+interval '5 minutes' where id=candidate.id;
    claims:=claims||jsonb_build_array(jsonb_build_object('id',candidate.id,'key',candidate.object_key));
    if jsonb_array_length(claims)>=claim_limit then exit;end if;
   end if;
  end loop;
  -- Retain deletion tombstones for 24 hours; ready/pending rows are never pruned.
  delete from photo_uploads where state='deleted' and cleanup_after<now()-interval '24 hours'
   and not exists(select 1 from storage.objects o where o.bucket_id='charger-drafts' and o.name=object_key);
  return jsonb_build_object('claims',claims);
 elsif action_name='ack_cleanup' then
  select * into r from photo_uploads where id=(payload->>'id')::uuid for update;
  if not found or r.state<>'deleting' then return jsonb_build_object('removed',false);end if;
  if exists(select 1 from storage.objects where bucket_id='charger-drafts' and name=r.object_key) then return jsonb_build_object('removed',false);end if;
  update photo_uploads set state='deleted',cleanup_after=now() where id=r.id;
  return jsonb_build_object('removed',true);
 end if;
 raise exception 'Unknown upload action';
end;$$;
revoke execute on function public.server_photo_upload(text,jsonb) from public,anon,authenticated;
grant execute on function public.server_photo_upload(text,jsonb) to service_role;
