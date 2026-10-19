-- VoltNest: run in a fresh Supabase project. No fictional seed data belongs here.
create extension if not exists pgcrypto;
create extension if not exists btree_gist;
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null check(length(display_name) between 1 and 80),
 email text not null,
 is_admin boolean not null default false,
 created_at timestamptz not null default now()
);
create table public.host_profiles (
 user_id uuid primary key references public.profiles(id),
 operator_name text not null,
 authorization_attested_at timestamptz not null default now()
);
create table public.marketplace_settings (
 id boolean primary key default true check(id),
 prelaunch boolean not null default true,
 deposit_percent integer not null default 30 check(deposit_percent between 1 and 100),
 commission_percent integer not null default 12 check(commission_percent between 0 and 100),
 hold_minutes integer not null default 10 check(hold_minutes between 1 and 30),
 free_cancellation_hours integer not null default 2 check(free_cancellation_hours between 0 and 168),
 grace_minutes integer not null default 15 check(grace_minutes between 0 and 120),
 retain_late_deposit boolean not null default true
);
insert into public.marketplace_settings(id) values(true);
create table public.charger_listings (
 id uuid primary key default gen_random_uuid(),
 host_id uuid not null references public.host_profiles(user_id),
 name text not null check(length(name) between 4 and 100),
 city text not null check(city in ('Mumbai','Pune','Bengaluru','Delhi')),
 area text not null check(length(area) between 3 and 100),
 public_lat numeric(8,5) not null check(public_lat between 6 and 38),
 public_lng numeric(8,5) not null check(public_lng between 68 and 98),
 residential boolean not null default false,
 description text not null check(length(description) between 20 and 2000),
 access_conditions text not null check(length(access_conditions) between 10 and 1000),
 amenities text[] not null default '{}',
 image_url text not null default '/images/courtyard.svg' check(image_url ~ '^(/images/|https://)'),
 status text not null default 'pending' check(status in ('pending','approved','rejected','disabled')),
 available boolean not null default true,
 manual_approval boolean not null default false,
 slot_minutes integer not null check(slot_minutes between 30 and 240 and slot_minutes%30=0),
 slot_price_paise integer not null check(slot_price_paise between 100 and 1000000),
 pricing_model text not null default 'fixed_slot' check(pricing_model='fixed_slot'),
 created_at timestamptz not null default now()
);
create table public.connectors (
 id uuid primary key default gen_random_uuid(), listing_id uuid not null unique references public.charger_listings(id) on delete cascade,
 connector_type text not null check(connector_type in ('Type 2','CCS2','LECCS')),
 current_type text not null check(current_type in ('AC','DC')),
 power_kw numeric(6,2) not null check(power_kw>0 and power_kw<=350),
 vehicle_categories text[] not null check(cardinality(vehicle_categories)>0 and vehicle_categories <@ array['car','two-wheeler']::text[]),
 check((connector_type='Type 2' and current_type='AC') or (connector_type in ('CCS2','LECCS') and current_type='DC')),
 check(connector_type<>'LECCS' or not ('car'=any(vehicle_categories)))
);
create table public.availability_schedules (
 id uuid primary key default gen_random_uuid(),listing_id uuid not null references public.charger_listings(id) on delete cascade,
 day_of_week integer not null check(day_of_week between 0 and 6),
 opens_minute integer not null check(opens_minute between 0 and 1380),
 closes_minute integer not null check(closes_minute between 60 and 1440),
 timezone text not null default 'Asia/Kolkata' check(timezone='Asia/Kolkata'),
 check(closes_minute>opens_minute), unique(listing_id,day_of_week)
);
create table public.bookings (
 id uuid primary key default gen_random_uuid(),reference text not null unique default 'VN-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,10)),
 driver_id uuid not null references public.profiles(id),listing_id uuid not null references public.charger_listings(id),
 starts_at timestamptz not null,ends_at timestamptz not null,check(ends_at>starts_at),
 status text not null default 'held' check(status in ('held','pending_approval','confirmed','completed','cancelled','expired','rejected','no_show','disputed')),
 payment_status text not null default 'unpaid' check(payment_status in ('unpaid','deposit_paid','paid','refunded')),
 total_paise integer not null check(total_paise>0),deposit_paise integer not null check(deposit_paise>0 and deposit_paise<=total_paise),
 commission_paise integer not null check(commission_paise>=0 and commission_paise<=total_paise),
 deposit_percent integer not null check(deposit_percent between 1 and 100),commission_percent integer not null check(commission_percent between 0 and 100),
 free_cancellation_hours integer not null default 2,grace_minutes integer not null default 15,retain_late_deposit boolean not null default true,
 check_in_code text not null default lpad((floor(random()*1000000))::text,6,'0'),
 simulated boolean not null default true check(simulated),created_at timestamptz not null default now(),
 constraint no_overlapping_reservations exclude using gist (listing_id with =, tstzrange(starts_at,ends_at,'[)') with &&) where (status in ('held','pending_approval','confirmed','disputed'))
);
create index bookings_driver on public.bookings(driver_id,starts_at);
create index bookings_listing on public.bookings(listing_id,starts_at);
create table public.slot_holds (booking_id uuid primary key references public.bookings(id),expires_at timestamptz not null);
create index holds_expiry on public.slot_holds(expires_at);
create table public.booking_state_history (
 id uuid primary key default gen_random_uuid(),booking_id uuid not null references public.bookings(id),actor_id uuid references public.profiles(id),event text not null,created_at timestamptz not null default now()
);
create table public.charging_sessions (
 booking_id uuid primary key references public.bookings(id),status text not null default 'not_started' check(status in ('not_started','checked_in','charging','completed')),
 checked_in_at timestamptz,started_at timestamptz,completed_at timestamptz
);
create table public.payment_records (
 id uuid primary key default gen_random_uuid(),booking_id uuid not null references public.bookings(id),kind text not null check(kind in ('deposit','balance')),
 amount_paise integer not null check(amount_paise>0),status text not null check(status in ('succeeded','failed','cancelled')),
 idempotency_key text not null unique check(length(idempotency_key) between 8 and 100),provider text not null default 'voltnest_simulator' check(provider='voltnest_simulator'),
 simulated boolean not null default true check(simulated),created_at timestamptz not null default now()
);
create unique index one_successful_payment_per_stage on public.payment_records(booking_id,kind) where status='succeeded';
create table public.transaction_ledger (
 id uuid primary key default gen_random_uuid(),booking_id uuid not null references public.bookings(id),payment_id uuid references public.payment_records(id),
 kind text not null check(kind in ('deposit','balance','refund','host_earning','commission')),amount_paise integer not null check(amount_paise<>0),created_at timestamptz not null default now(),
 check((kind='refund' and amount_paise<0) or (kind<>'refund' and amount_paise>0))
);
create index ledger_booking on public.transaction_ledger(booking_id);
create table public.refunds (
 id uuid primary key default gen_random_uuid(),booking_id uuid not null references public.bookings(id),amount_paise integer not null check(amount_paise>0),
 reason text not null,status text not null default 'simulated' check(status='simulated'),created_at timestamptz not null default now()
);
create table public.host_earnings (
 booking_id uuid primary key references public.bookings(id),host_id uuid not null references public.host_profiles(user_id),
 gross_paise integer not null,commission_paise integer not null,net_paise integer not null,check(net_paise=gross_paise-commission_paise),
 estimated boolean not null default true check(estimated),created_at timestamptz not null default now()
);
create table public.waitlist (
 id uuid primary key default gen_random_uuid(),email text not null unique check(length(email)<=254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$'),
 city text not null check(length(city) between 2 and 80),interest text not null check(interest in ('driver','host','both')),
 vehicle text not null check(vehicle in ('car','two-wheeler','both','none')),check(interest='host' or vehicle<>'none'),
 consent_at timestamptz not null default now(),consent_version text not null default 'prelaunch-v1',created_at timestamptz not null default now()
);
create table public.waitlist_rate_limits (key_hash text primary key,window_start timestamptz not null,attempts integer not null);
create table public.listing_moderation (
 id uuid primary key default gen_random_uuid(),listing_id uuid not null references public.charger_listings(id),admin_id uuid not null references public.profiles(id),status text not null,created_at timestamptz not null default now()
);
create table public.admin_audit_events (
 id uuid primary key default gen_random_uuid(),actor_id uuid references public.profiles(id),event text not null,entity_id uuid,created_at timestamptz not null default now()
);
create index listing_discovery on public.charger_listings(status,city,available);
create index history_booking on public.booking_state_history(booking_id,created_at);
create index payments_booking on public.payment_records(booking_id);
create or replace function public.on_auth_user_created() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin insert into profiles(id,display_name,email) values(new.id,left(coalesce(nullif(new.raw_user_meta_data->>'display_name',''),'VoltNest member'),80),coalesce(new.email,''));return new;end;$$;
create trigger new_auth_profile after insert on auth.users for each row execute function public.on_auth_user_created();
create or replace function public.is_admin() returns boolean language sql stable security definer set search_path=public,pg_temp as $$select coalesce((select is_admin from profiles where id=auth.uid()),false)$$;
create or replace function public.owns_listing(lid uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$select exists(select 1 from charger_listings where id=lid and host_id=auth.uid())$$;
create or replace function public.can_read_booking(bid uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$select exists(select 1 from bookings b join charger_listings l on l.id=b.listing_id where b.id=bid and (b.driver_id=auth.uid() or l.host_id=auth.uid() or public.is_admin()))$$;
create or replace function public.has_driver_booking(lid uuid) returns boolean language sql stable security definer set search_path=public,pg_temp as $$select exists(select 1 from bookings where listing_id=lid and driver_id=auth.uid())$$;
-- Restrict every table; all mutations pass through narrowly authorized RPCs below.
do $$declare t text;begin foreach t in array array['profiles','host_profiles','marketplace_settings','charger_listings','connectors','availability_schedules','bookings','slot_holds','booking_state_history','charging_sessions','payment_records','transaction_ledger','refunds','host_earnings','waitlist','waitlist_rate_limits','listing_moderation','admin_audit_events'] loop execute format('alter table public.%I enable row level security',t);end loop;end$$;
create policy own_profile on public.profiles for select to authenticated using(id=auth.uid() or public.is_admin());
create policy host_profile_read on public.host_profiles for select to authenticated using(user_id=auth.uid() or public.is_admin());
create policy settings_read on public.marketplace_settings for select using(true);
create policy listing_read on public.charger_listings for select using(status='approved' or host_id=auth.uid() or public.is_admin() or public.has_driver_booking(id));
create policy connector_read on public.connectors for select using(exists(select 1 from charger_listings l where l.id=listing_id));
create policy schedule_read on public.availability_schedules for select using(exists(select 1 from charger_listings l where l.id=listing_id));
create policy booking_read on public.bookings for select to authenticated using(public.can_read_booking(id));
create policy hold_read on public.slot_holds for select to authenticated using(public.can_read_booking(booking_id));
create policy history_read on public.booking_state_history for select to authenticated using(public.can_read_booking(booking_id));
create policy session_read on public.charging_sessions for select to authenticated using(public.can_read_booking(booking_id));
create policy payment_read on public.payment_records for select to authenticated using(public.can_read_booking(booking_id));
create policy ledger_read on public.transaction_ledger for select to authenticated using(public.can_read_booking(booking_id));
create policy refund_read on public.refunds for select to authenticated using(public.can_read_booking(booking_id));
create policy earnings_read on public.host_earnings for select to authenticated using(host_id=auth.uid() or public.is_admin());
create policy waitlist_admin on public.waitlist for select to authenticated using(public.is_admin());
create policy moderation_admin on public.listing_moderation for select to authenticated using(public.is_admin());
create policy audit_admin on public.admin_audit_events for select to authenticated using(public.is_admin());
revoke all on all tables in schema public from anon,authenticated;
grant select on public.marketplace_settings,public.charger_listings,public.connectors,public.availability_schedules to anon,authenticated;
-- Booking check-in codes are intentionally unavailable through direct table reads.
grant select on public.profiles,public.host_profiles,public.slot_holds,public.booking_state_history,public.charging_sessions,public.payment_records,public.transaction_ledger,public.refunds,public.host_earnings,public.waitlist,public.listing_moderation,public.admin_audit_events to authenticated;
grant select(id,reference,driver_id,listing_id,starts_at,ends_at,status,payment_status,total_paise,deposit_paise,commission_paise,deposit_percent,commission_percent,simulated,created_at) on public.bookings to authenticated;
revoke execute on all functions in schema public from public,anon,authenticated;
grant execute on function public.is_admin(),public.owns_listing(uuid),public.can_read_booking(uuid),public.has_driver_booking(uuid) to anon,authenticated;
