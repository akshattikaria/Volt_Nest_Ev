\set ON_ERROR_STOP on
-- Two real concurrent local connections. This file is disposable-harness only.
do $$begin if current_database()<>'voltnest_test' then raise exception 'Disposable test database required';end if;end;$$;
create extension if not exists dblink;
create temp table previous_upload_policy as select * from public.photo_upload_policy;
update public.photo_upload_policy set account_concurrent=1 where id=true;
insert into auth.users(id,email,raw_user_meta_data)
 values('72000000-0000-4000-a000-000000000001','concurrent-upload@example.invalid','{"display_name":"Concurrent upload"}');
create function public.test_concurrent_upload() returns boolean language plpgsql as $$
declare result jsonb;begin
 result:=public.server_photo_upload('reserve','{"ownerId":"72000000-0000-4000-a000-000000000001"}');
 perform pg_sleep(0.25);
 return result ? 'id';
end;$$;
select dblink_connect('upload_one','dbname=voltnest_test');
select dblink_connect('upload_two','dbname=voltnest_test');
select dblink_send_query('upload_one','select public.test_concurrent_upload()');
select dblink_send_query('upload_two','select public.test_concurrent_upload()');
create temp table upload_results(accepted boolean);
insert into upload_results select * from dblink_get_result('upload_one') as x(accepted boolean);
insert into upload_results select * from dblink_get_result('upload_two') as x(accepted boolean);
do $$begin
 if (select count(*) from upload_results)<>2 or (select count(*) from upload_results where accepted)<>1 then
  raise exception 'FAIL: concurrent admissions exceeded the last processing slot';
 end if;
 raise notice 'PASS: Two concurrent database connections admit exactly one upload at the processing cap';
 if (select count(*) from photo_uploads where owner_id='72000000-0000-4000-a000-000000000001')<>1 then
  raise exception 'FAIL: denied concurrent admission wrote a reservation';
 end if;
 raise notice 'PASS: Denied concurrent upload creates no extra reservation';
end;$$;
select dblink_disconnect('upload_one');
select dblink_disconnect('upload_two');
drop function public.test_concurrent_upload();
update public.photo_upload_policy p set account_concurrent=old.account_concurrent from previous_upload_policy old where p.id=old.id;
delete from public.photo_uploads where owner_id='72000000-0000-4000-a000-000000000001';
delete from auth.users where id='72000000-0000-4000-a000-000000000001';
