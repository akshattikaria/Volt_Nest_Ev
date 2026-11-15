-- A read-only deployment compatibility probe. No secret keys or private rows.
-- Deploy after both audit-hardening migrations; old schema must fail readiness.
create function public.prelaunch_readiness()
returns jsonb language sql stable security invoker
set search_path = public, pg_temp as $$
 select jsonb_build_object(
  'schemaVersion', '202611140003',
  'ready', coalesce((select prelaunch from public.marketplace_settings where id = true), false)
    and to_regprocedure('public.prelaunch_action(text,jsonb)') is not null
    and to_regprocedure('public.prelaunch_publication_action(text,jsonb)') is not null
    and to_regprocedure('public.prelaunch_admin_queue(text,integer,integer,text,text)') is not null
    and to_regprocedure('public.server_photo_upload(text,jsonb)') is not null
    and to_regclass('public.photo_uploads') is not null
    and to_regclass('public.photo_upload_policy') is not null
    and exists(select 1 from pg_catalog.pg_attribute
      where attrelid='public.host_applications'::regclass and attname='submission_version'
      and not attisdropped)
 );
$$;
revoke all on function public.prelaunch_readiness() from public;
grant execute on function public.prelaunch_readiness() to anon, authenticated;
