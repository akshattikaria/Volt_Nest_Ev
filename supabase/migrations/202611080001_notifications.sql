-- In-app notifications are transactionally emitted by existing marketplace actions.
-- No historical backfill, email delivery, external webhooks, or live bookings.
create table public.notifications (
 id uuid primary key default gen_random_uuid(),
 recipient_id uuid not null references public.profiles(id) on delete cascade,
 kind text not null check(kind in ('application_submitted','application_approved','application_changes_requested','application_rejected','privacy_requested','privacy_fulfilled','privacy_rejected')),
 title text not null check(length(title) between 1 and 120),
 body text not null check(length(body) between 1 and 500),
 href text not null,
 admin_scoped boolean not null default false,
 application_id uuid references public.host_applications(id) on delete cascade,
 privacy_request_id uuid references public.privacy_requests(id) on delete cascade,
 event_key text not null check(length(event_key) between 1 and 200),
 created_at timestamptz not null default clock_timestamp(),
 read_at timestamptz,
 unique(recipient_id,event_key),
 check(admin_scoped=(kind in ('application_submitted','privacy_requested'))),
 check((kind like 'application_%' and application_id is not null and privacy_request_id is null)
    or (kind like 'privacy_%' and privacy_request_id is not null and application_id is null)),
 check((admin_scoped and href='/admin')
    or (not admin_scoped and application_id is not null and href='/host/listings/'||application_id::text||'/edit')
    or (not admin_scoped and privacy_request_id is not null and href='/account')),
 check(read_at is null or read_at>=created_at)
);
create index notification_inbox_order on public.notifications(recipient_id,created_at desc,id desc);
create index notification_unread_count on public.notifications(recipient_id,admin_scoped) where read_at is null;
alter table public.notifications enable row level security;
create policy notification_recipient_read on public.notifications for select to authenticated
 using(recipient_id=auth.uid() and (not admin_scoped or public.is_admin()));
revoke all on public.notifications from public,anon,authenticated;
grant select on public.notifications to authenticated;

create function public.notify_application_review() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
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
  message_body:=case new.status when 'approved' then 'Your application has been approved for prelaunch publication. Reservations remain closed.' when 'changes_requested' then 'Your reviewer requested changes. Open your application to read the feedback and revise it.' else 'Your application was not approved. Open it to read the review feedback.' end;
  insert into notifications(recipient_id,kind,title,body,href,admin_scoped,application_id,event_key)
  values(owner_uuid,'application_'||new.status,message_title,message_body,'/host/listings/'||new.application_id::text||'/edit',false,new.application_id,event_name)
  on conflict(recipient_id,event_key) do nothing;
 end if;
 return new;
end;$$;
create trigger application_review_notification after insert on public.application_reviews
 for each row execute function public.notify_application_review();

create function public.notify_privacy_request() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
declare event_name text;begin
 if tg_op='INSERT' and new.status='pending' then
  event_name:='privacy:'||new.id::text||':requested';
  insert into notifications(recipient_id,kind,title,body,href,admin_scoped,privacy_request_id,event_key)
  select id,'privacy_requested','Privacy request awaiting review','An account privacy request requires operator attention. Open the protected request queue.','/admin',true,new.id,event_name from profiles where is_admin
  on conflict(recipient_id,event_key) do nothing;
 elsif tg_op='UPDATE' and old.status is distinct from new.status and new.status in ('fulfilled','rejected') then
  event_name:='privacy:'||new.id::text||':'||new.status;
  insert into notifications(recipient_id,kind,title,body,href,admin_scoped,privacy_request_id,event_key)
  values(new.user_id,'privacy_'||new.status,'Privacy request outcome recorded','Your privacy request has a recorded outcome. Open your account to read the operator note.','/account',false,new.id,event_name)
  on conflict(recipient_id,event_key) do nothing;
 end if;
 return new;
end;$$;
create trigger privacy_request_notification after insert or update on public.privacy_requests
 for each row execute function public.notify_privacy_request();

create function public.notification_json(n public.notifications) returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
 select jsonb_build_object('id',n.id,'kind',n.kind,'title',n.title,'body',n.body,'href',n.href,'createdAt',n.created_at,'readAt',n.read_at,'adminScoped',n.admin_scoped)
$$;
create function public.notification_inbox(page_size integer default 20,before_created_at timestamptz default null,before_id uuid default null) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();strong boolean:=public.is_admin();ps integer:=least(greatest(coalesce(page_size,20),1),50);entries jsonb;last_row notifications;has_more boolean;unread bigint;cutoff_value timestamptz:=clock_timestamp();begin
 if u is null then raise exception 'Sign in to read notifications' using errcode='42501';end if;
 if (before_created_at is null)<>(before_id is null) then raise exception 'Supply both notification cursor values' using errcode='22023';end if;
 select coalesce(jsonb_agg(notification_json(x) order by x.created_at desc,x.id desc),'[]'::jsonb) into entries
 from(select * from notifications where recipient_id=u and (not admin_scoped or strong) and (before_created_at is null or (created_at,id)<(before_created_at,before_id)) order by created_at desc,id desc limit ps)x;
 select * into last_row from notifications where recipient_id=u and (not admin_scoped or strong) and (before_created_at is null or (created_at,id)<(before_created_at,before_id)) order by created_at desc,id desc offset ps-1 limit 1;
 has_more:=last_row.id is not null and exists(select 1 from notifications where recipient_id=u and (not admin_scoped or strong) and (created_at,id)<(last_row.created_at,last_row.id));
 select count(*) into unread from notifications where recipient_id=u and (not admin_scoped or strong) and read_at is null;
 return jsonb_build_object('items',entries,'unreadCount',unread,'nextCursor',case when has_more then jsonb_build_object('createdAt',last_row.created_at,'id',last_row.id) else null end,'cutoff',cutoff_value);
end;$$;
create function public.mark_notification_read(notification_id uuid) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();strong boolean:=public.is_admin();n notifications;updated_count integer;unread bigint;begin
 if u is null then raise exception 'Sign in to manage notifications' using errcode='42501';end if;
 select * into n from notifications where id=notification_id and recipient_id=u and (not admin_scoped or strong) for update;
 if not found then raise exception 'Notification is not available to this account' using errcode='42501';end if;
 update notifications set read_at=greatest(clock_timestamp(),created_at) where id=n.id and read_at is null;
 get diagnostics updated_count=row_count;
 select count(*) into unread from notifications where recipient_id=u and (not admin_scoped or strong) and read_at is null;
 return jsonb_build_object('updatedCount',updated_count,'unreadCount',unread);
end;$$;
create function public.mark_all_notifications_read(cutoff timestamptz) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();strong boolean:=public.is_admin();updated_count integer;unread bigint;begin
 if u is null then raise exception 'Sign in to manage notifications' using errcode='42501';end if;
 if cutoff is null then raise exception 'Use the notification inbox cutoff' using errcode='22023';end if;
 update notifications set read_at=greatest(clock_timestamp(),created_at) where recipient_id=u and (not admin_scoped or strong) and read_at is null and created_at<=least(cutoff,clock_timestamp());
 get diagnostics updated_count=row_count;
 select count(*) into unread from notifications where recipient_id=u and (not admin_scoped or strong) and read_at is null;
 return jsonb_build_object('updatedCount',updated_count,'unreadCount',unread);
end;$$;

-- Include only the caller's currently visible notification records in their export.
alter function public.export_account() rename to export_account_before_notifications;
revoke all on function public.export_account_before_notifications() from public,anon,authenticated;
create function public.export_account() returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare base jsonb;u uuid:=auth.uid();strong boolean:=public.is_admin();begin
 base:=public.export_account_before_notifications();
 return base||jsonb_build_object('notifications',coalesce((select jsonb_agg(notification_json(n) order by n.created_at desc,n.id desc) from notifications n where n.recipient_id=u and (not n.admin_scoped or strong)),'[]'::jsonb));
end;$$;

revoke all on function public.notify_application_review(),public.notify_privacy_request(),public.notification_json(public.notifications),public.notification_inbox(integer,timestamptz,uuid),public.mark_notification_read(uuid),public.mark_all_notifications_read(timestamptz),public.export_account() from public,anon,authenticated;
grant execute on function public.notification_inbox(integer,timestamptz,uuid),public.mark_notification_read(uuid),public.mark_all_notifications_read(timestamptz),public.export_account() to authenticated;
