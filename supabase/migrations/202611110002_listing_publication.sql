-- Publication is independent of application review and host-declared availability.
-- A new approval must never clear a host pause or an administrator suspension.
create table public.listing_publications (
 application_id uuid primary key references public.host_applications(id) on delete cascade,
 host_paused boolean not null default false,
 admin_suspended boolean not null default false,
 moderation_reason text not null default '' check(length(moderation_reason)<=1500),
 version integer not null default 1 check(version>0),
 updated_at timestamptz not null default clock_timestamp()
);
create table public.listing_publication_events (
 id uuid primary key default gen_random_uuid(),
 application_id uuid not null references public.host_applications(id) on delete cascade,
 actor_id uuid references public.profiles(id) on delete set null,
 event text not null check(event in ('host_paused','host_resumed','admin_suspended','admin_reinstated')),
 reason text not null default '' check(length(reason)<=1500),
 created_at timestamptz not null default clock_timestamp()
);
create index listing_publication_events_parent on public.listing_publication_events(application_id,created_at desc,id);
alter table public.listing_publications enable row level security;
alter table public.listing_publication_events enable row level security;
create policy publication_owner_read on public.listing_publications for select to authenticated using(
 exists(select 1 from public.host_applications a where a.id=application_id and (a.owner_id=auth.uid() or public.is_admin()))
);
create policy publication_event_owner_read on public.listing_publication_events for select to authenticated using(
 exists(select 1 from public.host_applications a where a.id=application_id and (a.owner_id=auth.uid() or public.is_admin()))
);
revoke all on public.listing_publications,public.listing_publication_events from public,anon,authenticated,service_role;
grant select on public.listing_publications,public.listing_publication_events to authenticated;

-- A previously disabled linked listing remains suspended after an eventual rereview.
-- Initial state is not an action: no events or notifications are backfilled.
insert into public.listing_publications(application_id,admin_suspended,moderation_reason,updated_at)
 select a.id,coalesce(l.status='disabled',false),
  case when l.status='disabled' then 'This listing was disabled before publication controls were introduced.' else '' end,
  a.updated_at
 from public.host_applications a left join public.charger_listings l on l.id=a.listing_id;
create function public.initialize_listing_publication() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 insert into public.listing_publications(application_id) values(new.id);
 return new;
end;$$;
create trigger application_publication_initialize after insert on public.host_applications
 for each row execute function public.initialize_listing_publication();

-- Missing v2 application/publication records fail closed. This exposes only a boolean.
create function public.is_listing_public(listing_id uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select exists(select 1 from public.charger_listings l
  join public.host_applications a on a.listing_id=l.id
  join public.listing_publications p on p.application_id=a.id
  where l.id=$1 and l.status='approved' and a.status='approved' and not p.host_paused and not p.admin_suspended)
$$;
drop policy listing_read on public.charger_listings;
create policy listing_read on public.charger_listings for select using(
 public.is_listing_public(id) or host_id=auth.uid() or public.is_admin() or public.has_driver_booking(id)
);
-- Connector/schedule SELECT policies already inherit the charger's visibility through RLS.
create or replace function public.can_read_application_photo(photo_key text) returns boolean language sql stable security definer set search_path=public,pg_temp as $$
 select (auth.uid() is not null and split_part(photo_key,'/',1)=auth.uid()::text) or public.is_admin()
 or exists(select 1 from public.host_applications a
  where public.is_listing_public(a.listing_id)
   and exists(select 1 from jsonb_array_elements(coalesce(a.details->'photos','[]')) p where p->>'key'=photo_key))
$$;
create or replace function public.application_json(a public.host_applications) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('id',a.id,'ownerId',a.owner_id,'listingId',a.listing_id,'status',a.status,'details',a.details,'reviewReason',a.review_reason,'revision',a.revision,'createdAt',a.created_at,'updatedAt',a.updated_at,'submittedAt',a.submitted_at,
  'publication',jsonb_build_object('hostPaused',coalesce(p.host_paused,false),'adminSuspended',coalesce(p.admin_suspended,false),'publicVisible',public.is_listing_public(a.listing_id),'moderationReason',coalesce(p.moderation_reason,''),'version',coalesce(p.version,1),'updatedAt',coalesce(p.updated_at,a.created_at)))
 from (select 1) x left join public.listing_publications p on p.application_id=a.id
$$;
create or replace function public.prelaunch_listings(page_number integer default 1,page_size integer default 20,search_text text default '',city_filter text default '',connector_filter text default '',vehicle_filter text default '',speed_filter text default '',max_price_paise integer default 1000000,available_only boolean default false) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare items jsonb;total integer;ps integer:=least(greatest(page_size,1),100);pn integer:=greatest(page_number,1);begin
 if length(search_text)>100 then raise exception 'Search is too long';end if;
 with matches as(select l.* from public.charger_listings l join public.connectors c on c.listing_id=l.id where public.is_listing_public(l.id)
 and (search_text='' or position(lower(search_text) in lower(l.name||' '||l.city||' '||l.area))>0)
 and (city_filter='' or city_filter='All cities' or l.city=city_filter) and (connector_filter='' or c.connector_type=connector_filter)
 and (vehicle_filter='' or vehicle_filter=any(c.vehicle_categories)) and (speed_filter='' or (speed_filter='fast' and c.power_kw>=25) or (speed_filter='ac' and c.power_kw<25))
 and l.slot_price_paise<=max_price_paise and (not available_only or l.available))
 select (select count(*) from matches),coalesce((select jsonb_agg(public.listing_json(x) order by x.created_at desc,x.id) from(select * from matches order by created_at desc,id limit ps offset (pn-1)*ps)x),'[]') into total,items;
 return jsonb_build_object('listings',items,'pagination',jsonb_build_object('page',pn,'pageSize',ps,'total',total));
end;$$;
create or replace function public.prelaunch_listing(listing_id uuid) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select public.listing_json(l) from public.charger_listings l where l.id=$1 and public.is_listing_public(l.id)
$$;
create or replace function public.prelaunch_dashboard(page_number integer default 1,page_size integer default 20,search_text text default '',status_filter text default '') returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();ps integer:=least(greatest(page_size,1),100);pn integer:=greatest(page_number,1);strong boolean:=is_admin();apps jsonb;total integer;app_ids uuid[];begin
 if u is null then raise exception 'Sign in first' using errcode='42501';end if;
 if length(search_text)>100 then raise exception 'Search is too long';end if;
 select count(*) into total from host_applications a where (a.owner_id=u or strong) and (status_filter='' or a.status=status_filter) and (search_text='' or position(lower(search_text) in lower(coalesce(a.details->>'name','')||' '||coalesce(a.details->>'city','')))>0);
 select coalesce(jsonb_agg(application_json(a) order by a.updated_at desc,a.id),'[]'),coalesce(array_agg(a.id),'{}') into apps,app_ids from(select * from host_applications a where (a.owner_id=u or strong) and (status_filter='' or a.status=status_filter) and (search_text='' or position(lower(search_text) in lower(coalesce(a.details->>'name','')||' '||coalesce(a.details->>'city','')))>0) order by a.updated_at desc,a.id limit ps offset (pn-1)*ps)a;
 return jsonb_build_object(
 'profile',(select jsonb_build_object('name',display_name,'email',email,'city',city,'interest',interest,'vehicle',vehicle) from profiles where id=u),
 'savedIds',coalesce((select jsonb_agg(listing_id order by created_at desc) from saved_chargers where user_id=u),'[]'),
 'savedListings',coalesce((select jsonb_agg(public.listing_json(l) order by s.created_at desc) from saved_chargers s join charger_listings l on l.id=s.listing_id where s.user_id=u and public.is_listing_public(l.id)),'[]'),
 'applications',apps,
 'reviews',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'applicationId',r.application_id,'listingId',r.application_id,'actorId',r.actor_id,'status',r.status,'reason',r.reason,'revision',r.revision,'createdAt',r.created_at) order by r.created_at desc) from application_reviews r where r.application_id=any(app_ids)),'[]'),
 'privacyRequests',coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'userId',x.user_id,'kind',x.kind,'status',x.status,'reason',x.reason,'resolution',x.resolution,'createdAt',x.created_at,'resolvedAt',x.resolved_at) order by x.created_at desc) from(select * from privacy_requests where user_id=u or strong order by created_at desc limit ps offset (pn-1)*ps)x),'[]'),
 'waitlist',case when strong then coalesce((select jsonb_agg(jsonb_build_object('id',x.id,'email',x.email,'city',x.city,'interest',x.interest,'vehicle',x.vehicle,'createdAt',x.created_at) order by x.created_at desc) from(select * from waitlist order by created_at desc limit ps offset (pn-1)*ps)x),'[]') else '[]'::jsonb end,
 'stats',case when strong then jsonb_build_object('users',(select count(*) from profiles),'hosts',(select count(distinct owner_id) from host_applications),'waitlist',(select count(*) from waitlist),'privacyRequests',(select count(*) from privacy_requests where status='pending')) else null end,
 'pagination',jsonb_build_object('page',pn,'pageSize',ps,'total',total));
end;$$;

-- Extend only the kind/source checks; recipient, link, MFA and read-time checks remain.
alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications add constraint notifications_kind_check check(kind in (
 'application_submitted','application_approved','application_changes_requested','application_rejected',
 'privacy_requested','privacy_fulfilled','privacy_rejected','publication_suspended','publication_reinstated'));
do $$declare check_name text;found_count integer;begin
 select count(*),min(conname) into found_count,check_name from pg_constraint
 where conrelid='public.notifications'::regclass and contype='c'
 and position('kind' in pg_get_constraintdef(oid))>0
 and position('application_id' in pg_get_constraintdef(oid))>0
 and position('privacy_request_id' in pg_get_constraintdef(oid))>0;
 if found_count<>1 then raise exception 'Expected one notification source constraint';end if;
 execute format('alter table public.notifications drop constraint %I',check_name);
end;$$;
alter table public.notifications add constraint notifications_source_check check(
 ((kind like 'application_%' or kind like 'publication_%') and application_id is not null and privacy_request_id is null)
 or (kind like 'privacy_%' and privacy_request_id is not null and application_id is null));

create function public.notify_listing_publication() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare owner_uuid uuid;begin
 if new.event not in ('admin_suspended','admin_reinstated') then return new;end if;
 select owner_id into owner_uuid from public.host_applications where id=new.application_id;
 if owner_uuid is null then return new;end if;
 insert into public.notifications(recipient_id,kind,title,body,href,admin_scoped,application_id,event_key)
 values(owner_uuid,case when new.event='admin_suspended' then 'publication_suspended' else 'publication_reinstated' end,
  case when new.event='admin_suspended' then 'Your listing publication is suspended' else 'Your listing suspension has been lifted' end,
  case when new.event='admin_suspended' then 'An administrator suspended this listing. Open your private application to read the outcome. Reservations remain closed.'
   else 'An administrator lifted this listing suspension. Your host pause and application review still determine publication. Reservations remain closed.' end,
  '/host/listings/'||new.application_id::text||'/edit',false,new.application_id,'publication-event:'||new.id::text)
 on conflict(recipient_id,event_key) do nothing;
 return new;
end;$$;
create trigger listing_publication_notification after insert on public.listing_publication_events
 for each row execute function public.notify_listing_publication();

-- Review approval and actual publication are distinct decisions. An existing
-- host pause or suspension can still keep a newly approved application private.
create or replace function public.notify_application_review() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare owner_uuid uuid;event_name text;message_title text;message_body text;begin
 select owner_id into owner_uuid from host_applications where id=new.application_id;
 if owner_uuid is null then return new;end if;
 event_name:='application-review:'||new.id::text;
 if new.status='submitted' then
  insert into notifications(recipient_id,kind,title,body,href,admin_scoped,application_id,event_key)
  select id,'application_submitted','Host application ready for review','A host application has been submitted. Open the protected review queue to inspect it.','/admin',true,new.application_id,event_name from profiles where is_admin
  on conflict(recipient_id,event_key) do nothing;
 elsif new.status in ('approved','changes_requested','rejected') then
  message_title:=case new.status when 'approved' then 'Host application approved' when 'changes_requested' then 'Changes requested for your application' else 'Host application review completed' end;
  message_body:=case new.status when 'approved' then 'Your application review is approved. Check your listing''s publication status in your host workspace. Reservations remain closed.' when 'changes_requested' then 'Your reviewer requested changes. Open your application to read the feedback and revise it.' else 'Your application was not approved. Open it to read the review feedback.' end;
  insert into notifications(recipient_id,kind,title,body,href,admin_scoped,application_id,event_key)
  values(owner_uuid,'application_'||new.status,message_title,message_body,'/host/listings/'||new.application_id::text||'/edit',false,new.application_id,event_name)
  on conflict(recipient_id,event_key) do nothing;
 end if;
 return new;
end;$$;

create function public.prelaunch_publication_action(action_name text,payload jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
 u uuid:=auth.uid();a public.host_applications;p public.listing_publications;
 desired boolean;expected integer;application_uuid uuid;reason_value text:='';event_name text;listing_status text;
begin
 if u is null then raise exception 'Sign in first' using errcode='42501';end if;
 if action_name is null or action_name not in ('set_publication','moderate_publication')
  or payload is null or jsonb_typeof(payload)<>'object' or octet_length(payload::text)>8192 then
  raise exception 'Invalid publication request' using errcode='22023';end if;
 if exists(select 1 from jsonb_object_keys(payload) k where k not in ('id','expectedVersion',case when action_name='set_publication' then 'paused' else 'suspended' end,case when action_name='moderate_publication' then 'reason' else 'paused' end))
  or jsonb_typeof(payload->'id') is distinct from 'string'
  or coalesce(payload->>'id','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  or jsonb_typeof(payload->'expectedVersion') is distinct from 'number' then
  raise exception 'Check the publication fields' using errcode='22023';end if;
 if (payload->>'expectedVersion')::numeric not between 1 and 2147483647
  or (payload->>'expectedVersion')::numeric<>trunc((payload->>'expectedVersion')::numeric) then
  raise exception 'Use the current publication version' using errcode='22023';end if;
 application_uuid:=(payload->>'id')::uuid;expected:=(payload->>'expectedVersion')::integer;
 if action_name='moderate_publication' then
  if not public.is_admin() then raise exception 'Administrator MFA required' using errcode='42501';end if;
  if jsonb_typeof(payload->'suspended') is distinct from 'boolean' or jsonb_typeof(payload->'reason') is distinct from 'string' then
   raise exception 'Choose a suspension decision and reason' using errcode='22023';end if;
  desired:=(payload->>'suspended')::boolean;reason_value:=trim(payload->>'reason');
  if length(reason_value) not between 10 and 1500 then raise exception 'Explain the moderation outcome in 10 to 1500 characters' using errcode='22023';end if;
 else
  if jsonb_typeof(payload->'paused') is distinct from 'boolean' then raise exception 'Choose a publication state' using errcode='22023';end if;
  desired:=(payload->>'paused')::boolean;
 end if;
 -- All application review/edit paths take the application lock first as well.
 select * into a from public.host_applications where id=application_uuid for update;
 if not found then raise exception 'Application not found' using errcode='P0002';end if;
 if action_name='set_publication' and a.owner_id<>u then raise exception 'Only the owner may change host publication' using errcode='42501';end if;
 if a.listing_id is null then raise exception 'This application has no published listing' using errcode='22023';end if;
 select * into p from public.listing_publications where application_id=a.id for update;
 if not found then raise exception 'Publication state is unavailable' using errcode='P0002';end if;
 select status into listing_status from public.charger_listings where id=a.listing_id for update;
 if not found then raise exception 'Linked listing is unavailable' using errcode='P0002';end if;
 if action_name='set_publication' and not desired then
  if p.admin_suspended then raise exception 'This listing is suspended by an administrator. Read the private moderation outcome.' using errcode='42501';end if;
  if a.status<>'approved' or listing_status is distinct from 'approved' then raise exception 'Wait for application approval before resuming publication' using errcode='22023';end if;
 end if;
 if (action_name='set_publication' and p.host_paused=desired) or (action_name='moderate_publication' and p.admin_suspended=desired) then return public.application_json(a);end if;
 if p.version<>expected then raise exception 'Publication changed. Refresh the application before deciding again.' using errcode='40001';end if;
 if action_name='set_publication' then
  update public.listing_publications set host_paused=desired,version=version+1,updated_at=clock_timestamp() where application_id=a.id;
  event_name:=case when desired then 'host_paused' else 'host_resumed' end;
 else
  update public.listing_publications set admin_suspended=desired,moderation_reason=reason_value,version=version+1,updated_at=clock_timestamp() where application_id=a.id;
  -- Backfilled disabled listings have both the historical status and the new
  -- suspension. A deliberate reinstatement can restore that approved review,
  -- but must never approve a draft/revision or erase the host's pause.
  if not desired and a.status='approved' and listing_status='disabled' then
   update public.charger_listings set status='approved' where id=a.listing_id;
  end if;
  event_name:=case when desired then 'admin_suspended' else 'admin_reinstated' end;
 end if;
 insert into public.listing_publication_events(application_id,actor_id,event,reason) values(a.id,u,event_name,reason_value);
 insert into public.admin_audit_events(actor_id,event,entity_id) values(u,'publication '||event_name,a.id);
 return public.application_json(a);
end;$$;

-- A hidden bookmark can still be removed, while new hidden bookmarks are denied.
alter function public.prelaunch_action(text,jsonb) rename to prelaunch_action_before_publication;
revoke all on function public.prelaunch_action_before_publication(text,jsonb) from public,anon,authenticated,service_role;
create function public.prelaunch_action(action_name text,payload jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();lid uuid;removed_count integer;begin
 if action_name is null or action_name not in ('toggle_saved','clear_unavailable_saved') then return public.prelaunch_action_before_publication(action_name,payload);end if;
 if u is null then raise exception 'Sign in first' using errcode='42501';end if;
 if action_name='clear_unavailable_saved' then
  if payload is distinct from '{}'::jsonb then raise exception 'Send an empty cleanup request' using errcode='22023';end if;
  perform pg_advisory_xact_lock(hashtextextended('prelaunch-user:'||u::text,0));
  delete from public.saved_chargers where user_id=u and not public.is_listing_public(listing_id);
  get diagnostics removed_count=row_count;
  return jsonb_build_object('removedCount',removed_count);
 end if;
 if payload is null or jsonb_typeof(payload)<>'object' or octet_length(payload::text)>1024
  or jsonb_typeof(payload->'listingId') is distinct from 'string'
  or coalesce(payload->>'listingId','') !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
  raise exception 'Invalid saved charger request' using errcode='22023';end if;
 lid:=(payload->>'listingId')::uuid;
 perform pg_advisory_xact_lock(hashtextextended('prelaunch-user:'||u::text,0));
 if exists(select 1 from public.saved_chargers where user_id=u and listing_id=lid) then
  delete from public.saved_chargers where user_id=u and listing_id=lid;return jsonb_build_object('saved',false);end if;
 if not public.is_listing_public(lid) then raise exception 'Charger not found' using errcode='P0002';end if;
 if (select count(*) from public.saved_chargers where user_id=u)>=100 then raise exception 'You can save up to 100 chargers';end if;
 insert into public.saved_chargers(user_id,listing_id) values(u,lid) on conflict do nothing;
 return jsonb_build_object('saved',true);
end;$$;
-- Real reservations remain closed even if an operator accidentally flips settings.
-- The fictional SQLite simulator and original historical SQL tests are separate.
create or replace function public.marketplace_action(action_name text,payload jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin raise exception 'Prelaunch: use the current account, application and publication workflows. Real reservations and legacy listing mutations are disabled.' using errcode='42501';end;$$;
revoke all on function public.marketplace_action_legacy(text,jsonb) from public,anon,authenticated,service_role;

revoke all on function public.initialize_listing_publication(),public.is_listing_public(uuid),public.notify_listing_publication(),public.prelaunch_publication_action(text,jsonb),public.prelaunch_action(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.is_listing_public(uuid) to anon,authenticated;
grant execute on function public.prelaunch_publication_action(text,jsonb),public.prelaunch_action(text,jsonb) to authenticated;
