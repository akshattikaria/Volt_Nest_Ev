begin;
create function public.test_assert(ok boolean,label text) returns void language plpgsql as $$
begin
 if ok is not true then raise exception 'FAIL: %',label;end if;
 raise notice 'PASS: %',label;
end;$$;
grant execute on function public.test_assert(boolean,text) to anon,authenticated;
set local role anon;
select public.test_assert(
 (public.prelaunch_readiness()->>'ready')::boolean
 and public.prelaunch_readiness()->>'schemaVersion'='202611140003',
 'Anonymous readiness verifies the current migration capabilities without private-table privileges');
reset role;
update public.marketplace_settings set prelaunch=false where id=true;
set local role anon;
select public.test_assert(not (public.prelaunch_readiness()->>'ready')::boolean,
 'Readiness fails closed when the operator disables the prelaunch safety setting');
reset role;
rollback;
