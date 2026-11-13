\set ON_ERROR_STOP on
do $$
declare state public.listing_publications;
begin
 select * into state from public.listing_publications
  where application_id='90000000-0000-4000-a000-000000000005';
 if not found then raise exception 'FAIL: linked pre-existing applications must receive publication state';end if;
 raise notice 'PASS: Publication migration backfills existing application state';
 if state.host_paused or not state.admin_suspended or state.version<>1 then
  raise exception 'FAIL: disabled historical listing must backfill as independently suspended';
 end if;
 raise notice 'PASS: Previously disabled listing backfills with suspension and initial concurrency version';
 if public.is_listing_public('90000000-0000-4000-a000-000000000003') then
  raise exception 'FAIL: publication upgrade cannot expose a disabled historical facility';
 end if;
 raise notice 'PASS: Publication upgrade keeps historical disabled facilities private';
 if exists(select 1 from public.listing_publication_events where application_id='90000000-0000-4000-a000-000000000005') then
  raise exception 'FAIL: migration backfill must not invent publication audit events';
 end if;
 raise notice 'PASS: Publication upgrade does not invent historical user actions';
 if exists(select 1 from public.notifications where application_id='90000000-0000-4000-a000-000000000005') then
  raise exception 'FAIL: migration backfill must not send historical notifications';
 end if;
 raise notice 'PASS: Publication upgrade does not replay old activity into notifications';
 if not exists(select 1 from public.bookings where id='90000000-0000-4000-a000-000000000004'
  and commission_percent=12 and commission_paise=2400 and deposit_paise=6000) then
  raise exception 'FAIL: publication upgrade changed historical booking policy';
 end if;
 raise notice 'PASS: Publication upgrade preserves historical booking policy snapshots';
 if not exists(select 1 from public.host_earnings where booking_id='90000000-0000-4000-a000-000000000004'
  and net_paise=17600 and commission_paise=2400) then
  raise exception 'FAIL: publication upgrade changed historical host earnings';
 end if;
 raise notice 'PASS: Publication upgrade preserves historical host earnings';
end;$$;

-- Exercise deliberate recovery of the backfilled status inside a rollback so
-- the subsequent suites still see the original historical fixture unchanged.
begin;
update public.profiles set is_admin=true where id='90000000-0000-4000-a000-000000000002';
set local role authenticated;
select set_config('request.jwt.claim.sub','90000000-0000-4000-a000-000000000002',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select public.prelaunch_publication_action('set_publication','{"id":"90000000-0000-4000-a000-000000000005","paused":true,"expectedVersion":1}');
select public.prelaunch_publication_action('moderate_publication','{"id":"90000000-0000-4000-a000-000000000005","suspended":false,"reason":"Historical publication concern reviewed and resolved.","expectedVersion":2}');
do $$begin
 if not exists(select 1 from public.charger_listings where id='90000000-0000-4000-a000-000000000003' and status='approved') then
  raise exception 'FAIL: reinstatement did not restore the linked historical approved listing';
 end if;
 raise notice 'PASS: Deliberate reinstatement restores a backfilled disabled listing with an approved application';
 if public.is_listing_public('90000000-0000-4000-a000-000000000003') then
  raise exception 'FAIL: reinstatement erased the hosts independent pause';
 end if;
 raise notice 'PASS: Backfilled listing reinstatement preserves the hosts explicit pause';
 if not exists(select 1 from public.listing_publications where application_id='90000000-0000-4000-a000-000000000005' and host_paused and not admin_suspended and version=3) then
  raise exception 'FAIL: reinstatement did not preserve independent state and version';
 end if;
 raise notice 'PASS: Historical reinstatement records the new publication version without changing host intent';
end;$$;
select public.prelaunch_publication_action('set_publication','{"id":"90000000-0000-4000-a000-000000000005","paused":false,"expectedVersion":3}');
do $$begin
 if not public.is_listing_public('90000000-0000-4000-a000-000000000003') then
  raise exception 'FAIL: approved and reinstated historical listing cannot be resumed';
 end if;
 raise notice 'PASS: The owner can explicitly resume a reinstated historical approved listing';
end;$$;
select public.prelaunch_action('save_application','{"id":"90000000-0000-4000-a000-000000000005","details":{"name":"Revised historical disabled application"}}');
select public.prelaunch_publication_action('moderate_publication','{"id":"90000000-0000-4000-a000-000000000005","suspended":true,"reason":"The revised facility requires an additional review.","expectedVersion":4}');
select public.prelaunch_publication_action('moderate_publication','{"id":"90000000-0000-4000-a000-000000000005","suspended":false,"reason":"The moderation issue is resolved; application review remains.","expectedVersion":5}');
do $$begin
 if not exists(select 1 from public.charger_listings where id='90000000-0000-4000-a000-000000000003' and status='pending')
  or not exists(select 1 from public.host_applications where id='90000000-0000-4000-a000-000000000005' and status='draft')
  or public.is_listing_public('90000000-0000-4000-a000-000000000003') then
  raise exception 'FAIL: reinstating moderation approved an unreviewed draft';
 end if;
 raise notice 'PASS: Reinstatement never promotes an unreviewed historical application revision';
end;$$;
rollback;

-- Remove only this synthetic application so later independent suite counts keep
-- their original meaning. Its historical listing/bookings/ledger stay intact.
delete from public.host_applications where id='90000000-0000-4000-a000-000000000005';
