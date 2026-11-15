\set ON_ERROR_STOP on
begin;
create function public.test_assert(ok boolean,label text) returns void language plpgsql as $$begin if ok is not true then raise exception 'FAIL: %',label;end if;raise notice 'PASS: %',label;end;$$;
create function public.test_denied(query text,label text) returns void language plpgsql as $$begin begin execute query;exception when insufficient_privilege then raise notice 'PASS: %',label;return;end;raise exception 'FAIL: expected access denial: %',label;end;$$;
create function public.test_rejected(query text,label text) returns void language plpgsql as $$begin begin execute query;exception when others then raise notice 'PASS: %',label;return;end;raise exception 'FAIL: expected rejected operation: %',label;end;$$;
create function public.test_stale(query text,label text) returns void language plpgsql as $$begin begin execute query;exception when serialization_failure then raise notice 'PASS: %',label;return;end;raise exception 'FAIL: expected stale publication version: %',label;end;$$;
grant execute on function public.test_assert(boolean,text),public.test_denied(text,text),public.test_rejected(text,text),public.test_stale(text,text) to anon,authenticated,service_role;

insert into auth.users(id,email,raw_user_meta_data) values
('40000000-0000-4000-a000-000000000001','publication-host@test.invalid','{"display_name":"Publication host"}'),
('40000000-0000-4000-a000-000000000002','publication-driver@test.invalid','{"display_name":"Publication driver"}'),
('40000000-0000-4000-a000-000000000003','publication-admin@test.invalid','{"display_name":"Publication administrator"}'),
('40000000-0000-4000-a000-000000000004','publication-other@test.invalid','{"display_name":"Other member"}');
update profiles set is_admin=true where id='40000000-0000-4000-a000-000000000003';
insert into storage.objects(bucket_id,name) values('charger-drafts','40000000-0000-4000-a000-000000000001/41000000-0000-4000-a000-000000000001.webp');

set local role anon;select set_config('request.jwt.claim.sub','',true);
select test_denied($q$select prelaunch_publication_action('set_publication','{}')$q$,'Anonymous callers cannot change publication');
select test_denied('select * from listing_publications','Anonymous callers cannot inspect publication moderation notes');
select test_denied('select * from listing_publication_events','Anonymous callers cannot inspect publication event history');
select test_denied($q$select prelaunch_action('clear_unavailable_saved','{}')$q$,'Anonymous callers cannot clear another users shortlist');

set local role authenticated;select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select prelaunch_action('save_application','{"details":{"name":"Unlinked publication draft"}}')->>'id' as draft \gset
select test_assert((prelaunch_application(:'draft')->'publication'->>'version')::integer=1,'Every new application receives initialized publication state');
select test_assert(not (prelaunch_application(:'draft')->'publication'->>'publicVisible')::boolean,'An unlinked draft can never be publicly visible');
select test_rejected(format($q$select prelaunch_publication_action('set_publication','{"id":"%s","paused":true,"expectedVersion":1}')$q$,:'draft'),'An owner cannot pause an application with no listing');

select prelaunch_action('save_application','{"details":{"name":"Publication primary space","city":"Pune","area":"Test district","lat":18.52,"lng":73.85,"connector":"Type 2","current":"AC","power":7.4,"vehicles":["car"],"price":20000,"duration":120,"description":"Authorized facility used only for isolated publication policy tests.","access":"Meet the authorized host at the marked test entry.","amenities":[],"manualApproval":false,"residential":true,"authorized":true,"schedules":[{"day":1,"opens":360,"closes":1200}],"photos":[{"key":"40000000-0000-4000-a000-000000000001/41000000-0000-4000-a000-000000000001.webp"}]}}')->>'id' as app \gset
select prelaunch_action('submit_application',jsonb_build_object('id',:'app'));
select prelaunch_action('save_application','{"details":{"name":"Publication shared photo space","city":"Pune","area":"Second district","lat":18.52,"lng":73.85,"connector":"Type 2","current":"AC","power":7.4,"vehicles":["car"],"price":20000,"duration":120,"description":"Another authorized fixture sharing the same sanitized test image.","access":"Meet the authorized host at the marked second entry.","amenities":[],"manualApproval":false,"residential":true,"authorized":true,"schedules":[{"day":1,"opens":360,"closes":1200}],"photos":[{"key":"40000000-0000-4000-a000-000000000001/41000000-0000-4000-a000-000000000001.webp"}]}}')->>'id' as app2 \gset
select prelaunch_action('submit_application',jsonb_build_object('id',:'app2'));

select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000003',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select prelaunch_action('review_application',jsonb_build_object('id',:'app','expectedRevision',(prelaunch_application(:'app')->>'revision')::integer,'expectedSubmissionVersion',(prelaunch_application(:'app')->>'submissionVersion')::integer,'status','approved','reason','Reviewed for disposable prelaunch publication.'))->>'listingId' as listing \gset
select prelaunch_action('review_application',jsonb_build_object('id',:'app2','expectedRevision',(prelaunch_application(:'app2')->>'revision')::integer,'expectedSubmissionVersion',(prelaunch_application(:'app2')->>'submissionVersion')::integer,'status','approved','reason','Reviewed the second disposable test facility.'))->>'listingId' as listing2 \gset
select test_assert((prelaunch_application(:'app')->'publication'->>'publicVisible')::boolean,'Approved application and listing begin publicly visible');
select test_assert((prelaunch_application(:'app')->'publication'->>'version')::integer=1,'Application approval does not rewrite independent publication intent');

set local role anon;select set_config('request.jwt.claim.sub','',true);
select test_assert(is_listing_public(:'listing'),'The shared public predicate recognizes an approved unsuspended listing');
select test_assert(prelaunch_listing(:'listing')->>'id'=:'listing','Public detail exposes a visible listing');
select test_assert((select count(*) from charger_listings where id=:'listing')=1,'Public listing row policy agrees with detail visibility');
select test_assert((select count(*) from storage.objects where bucket_id='charger-drafts')=1,'A visible approved application makes its sanitized image signable');

set local role authenticated;select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000002',true);
select prelaunch_action('toggle_saved',jsonb_build_object('listingId',:'listing'));
select test_assert(prelaunch_dashboard()->'savedListings'->0->>'id'=:'listing','Drivers can initially save a publicly visible space');
select test_assert((select count(*) from listing_publications)=0,'Ordinary members cannot inspect other owners publication flags or reasons');
select test_assert((select count(*) from listing_publication_events)=0,'Ordinary members cannot inspect another owners event history');

select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000001',true);
select prelaunch_publication_action('set_publication',jsonb_build_object('id',:'app','paused',true,'expectedVersion',1));
select test_assert((prelaunch_application(:'app')->'publication'->>'hostPaused')::boolean,'An owner can pause their linked listing');
select test_assert(not (prelaunch_application(:'app')->'publication'->>'adminSuspended')::boolean,'Host pause does not alter administrator suspension');
select test_assert((prelaunch_application(:'app')->'publication'->>'version')::integer=2,'A real host intent change advances the publication version');
select test_assert(prelaunch_application(:'app')->'publication'->>'updatedAt' is not null,'Current publication metadata includes its update timestamp');
select test_assert((select count(*) from listing_publication_events where application_id=:'app' and event='host_paused')=1,'A host pause has one durable event');
select prelaunch_publication_action('set_publication',jsonb_build_object('id',:'app','paused',true,'expectedVersion',1));
select test_assert((prelaunch_application(:'app')->'publication'->>'version')::integer=2,'Retrying an already desired pause is idempotent despite an old version');
select test_assert((select count(*) from listing_publication_events where application_id=:'app')=1,'A duplicate host pause does not append another event');
select test_assert((select available from charger_listings where id=:'listing'),'Pausing publication does not falsify technical charger availability');

set local role anon;select set_config('request.jwt.claim.sub','',true);
select test_assert(not is_listing_public(:'listing'),'A paused listing fails the central public predicate');
select test_assert(prelaunch_listing(:'listing') is null,'A paused listing has no public detail payload');
select test_assert((prelaunch_listings(1,20,'Publication primary')->'pagination'->>'total')::integer=0,'Paused listings are excluded from public search counts and rows');
select test_assert((select count(*) from charger_listings where id=:'listing')=0,'Direct listing reads cannot bypass host pause');
select test_assert((select count(*) from connectors where listing_id=:'listing')=0,'Connector reads inherit hidden listing protection');
select test_assert((select count(*) from availability_schedules where listing_id=:'listing')=0,'Schedule reads inherit hidden listing protection');
select test_assert((select count(*) from storage.objects where bucket_id='charger-drafts')=1,'A shared image remains public when another visible listing references it');

set local role authenticated;select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000002',true);
select test_assert(jsonb_array_length(prelaunch_dashboard()->'savedIds')=1,'Pausing preserves the users saved relationship');
select test_assert(jsonb_array_length(prelaunch_dashboard()->'savedListings')=0,'Saved snapshots cannot leak hidden listing details back into discovery');
select prelaunch_action('toggle_saved',jsonb_build_object('listingId',:'listing'));
select test_assert(jsonb_array_length(prelaunch_dashboard()->'savedIds')=0,'A driver can remove a hidden saved charger');
select test_rejected(format($q$select prelaunch_action('toggle_saved','{"listingId":"%s"}')$q$,:'listing'),'A driver cannot newly save a hidden charger by its UUID');
reset role;
insert into saved_chargers(user_id,listing_id) values
 ('40000000-0000-4000-a000-000000000002',:'listing'),
 ('40000000-0000-4000-a000-000000000002',:'listing2'),
 ('40000000-0000-4000-a000-000000000004',:'listing');
set local role authenticated;select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000002',true);
select test_assert((prelaunch_action('clear_unavailable_saved','{}')->>'removedCount')::integer=1,'Shortlist cleanup removes only the callers hidden saved relationship');
select test_assert(jsonb_array_length(prelaunch_dashboard()->'savedIds')=1 and prelaunch_dashboard()->'savedListings'->0->>'id'=:'listing2','Shortlist cleanup preserves a currently visible saved space');
select test_assert((prelaunch_action('clear_unavailable_saved','{}')->>'removedCount')::integer=0,'Shortlist cleanup is idempotent when no unavailable saved spaces remain');
select test_rejected($q$select prelaunch_action('clear_unavailable_saved','{"userId":"40000000-0000-4000-a000-000000000004"}')$q$,'Shortlist cleanup rejects payloads targeting another account');
select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000004',true);
select test_assert(jsonb_array_length(prelaunch_dashboard()->'savedIds')=1,'Shortlist cleanup never removes another account bookmark');
select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000002',true);
select test_denied(format($q$select prelaunch_publication_action('set_publication','{"id":"%s","paused":false,"expectedVersion":2}')$q$,:'app'),'Another user cannot resume the owner listing');
select test_denied(format($q$select prelaunch_publication_action('moderate_publication','{"id":"%s","suspended":true,"reason":"Unauthorized moderation attempt","expectedVersion":2}')$q$,:'app'),'An ordinary member cannot suspend a listing');
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select test_denied(format($q$select prelaunch_publication_action('moderate_publication','{"id":"%s","suspended":true,"reason":"MFA without administrator role","expectedVersion":2}')$q$,:'app'),'MFA alone does not grant publication moderation');

select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000003',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select test_denied(format($q$select prelaunch_publication_action('moderate_publication','{"id":"%s","suspended":true,"reason":"Administrator without MFA","expectedVersion":2}')$q$,:'app'),'An administrator at AAL1 cannot moderate publication');
select test_assert((select count(*) from listing_publications)=0,'Weak administrator sessions cannot read other hosts publication notes');
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select test_denied(format($q$select prelaunch_publication_action('set_publication','{"id":"%s","paused":false,"expectedVersion":2}')$q$,:'app'),'Administrators cannot impersonate the host visibility choice');

select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000001',true);
select prelaunch_publication_action('set_publication',jsonb_build_object('id',:'app','paused',false,'expectedVersion',2));
select test_assert((prelaunch_application(:'app')->'publication'->>'publicVisible')::boolean,'The owner can resume an approved unsuspended listing');
select test_stale(format($q$select prelaunch_publication_action('set_publication','{"id":"%s","paused":true,"expectedVersion":1}')$q$,:'app'),'A stale different host intent cannot overwrite a newer choice');
select prelaunch_publication_action('set_publication',jsonb_build_object('id',:'app','paused',false,'expectedVersion',1));
select test_assert((prelaunch_application(:'app')->'publication'->>'version')::integer=3,'An already desired resume preserves the current version');

select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000003',true);
select prelaunch_publication_action('moderate_publication',jsonb_build_object('id',:'app','suspended',true,'reason','Sensitive inspection report R1 requires operator follow-up.','expectedVersion',3));
select test_assert((prelaunch_application(:'app')->'publication'->>'adminSuspended')::boolean,'A current MFA administrator can suspend publication');
select test_assert(not (prelaunch_application(:'app')->'publication'->>'hostPaused')::boolean,'Administrator suspension preserves the host publication choice');
select test_assert((prelaunch_application(:'app')->'publication'->>'version')::integer=4,'A moderator intent change advances the same concurrency version');
select test_assert(exists(select 1 from admin_audit_events where actor_id='40000000-0000-4000-a000-000000000003' and entity_id=:'app'),'A publication moderation change creates an administrator audit event');
select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000001',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select test_assert(prelaunch_application(:'app')->'publication'->>'moderationReason'='Sensitive inspection report R1 requires operator follow-up.','The owner can read the current private moderation outcome');
select test_assert((select count(*) from notifications where kind='publication_suspended')=1,'Suspension sends exactly one owner notification');
select test_assert(not exists(select 1 from notifications where kind='publication_suspended' and (title||body) like '%Sensitive inspection%'),'Notification previews do not copy private moderation reasons');
select test_assert(exists(select 1 from notifications where kind='publication_suspended' and href='/host/listings/'||:'app'||'/edit' and not admin_scoped),'Publication notifications link to the owners application');
select test_rejected(format($q$select prelaunch_publication_action('set_publication','{"id":"%s","paused":false,"expectedVersion":4}')$q$,:'app'),'Host resume is rejected during suspension even if already unpaused');
select prelaunch_publication_action('set_publication',jsonb_build_object('id',:'app','paused',true,'expectedVersion',4));
select test_assert((prelaunch_application(:'app')->'publication'->>'hostPaused')::boolean and (prelaunch_application(:'app')->'publication'->>'adminSuspended')::boolean,'An owner can additionally pause a suspended listing without clearing moderation');
select prelaunch_action('save_application',jsonb_build_object('id',:'app','details',jsonb_build_object('access','Clarified authorized host instructions for a new review.')));
select test_assert(prelaunch_application(:'app')->>'status'='draft','Editing a published application starts a new draft review');
select test_assert((prelaunch_application(:'app')->'publication'->>'version')::integer=5 and (prelaunch_application(:'app')->'publication'->>'hostPaused')::boolean and (prelaunch_application(:'app')->'publication'->>'adminSuspended')::boolean,'Draft edits preserve both independent publication decisions and version');

select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000003',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select prelaunch_publication_action('moderate_publication',jsonb_build_object('id',:'app','suspended',true,'reason','A duplicate callback must not replace the current note.','expectedVersion',3));
select test_assert(prelaunch_application(:'app')->'publication'->>'moderationReason'='Sensitive inspection report R1 requires operator follow-up.','Idempotent suspension retries do not replace the original moderation note');
select test_assert((prelaunch_application(:'app')->'publication'->>'version')::integer=5,'Idempotent moderator retries do not advance the version');
select prelaunch_publication_action('moderate_publication',jsonb_build_object('id',:'app','suspended',false,'reason','Inspection concern resolved; application still needs review.','expectedVersion',5));
select test_assert((prelaunch_application(:'app')->'publication'->>'hostPaused')::boolean,'Administrative reinstatement preserves an existing host pause');
select test_assert(not (prelaunch_application(:'app')->'publication'->>'publicVisible')::boolean,'Reinstating moderation does not publish an unreviewed draft');
select test_assert(prelaunch_application(:'app')->'publication'->>'moderationReason'='Inspection concern resolved; application still needs review.','Reinstatement records its own private outcome note');

select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000001',true);
select prelaunch_action('submit_application',jsonb_build_object('id',:'app'));
select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000003',true);
select prelaunch_action('review_application',jsonb_build_object('id',:'app','expectedRevision',(prelaunch_application(:'app')->>'revision')::integer,'expectedSubmissionVersion',(prelaunch_application(:'app')->>'submissionVersion')::integer,'status','approved','reason','Revision reviewed without changing the host pause.'));
select test_assert((prelaunch_application(:'app')->'publication'->>'hostPaused')::boolean and not (prelaunch_application(:'app')->'publication'->>'publicVisible')::boolean,'Reapproval cannot automatically clear the hosts pause');
select test_assert((prelaunch_application(:'app')->'publication'->>'version')::integer=6,'Review approval leaves publication concurrency state untouched');
select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000001',true);
select test_assert(exists(select 1 from notifications where application_id=:'app' and kind='application_approved' and position('publication status' in body)>0),'Approval notifications distinguish application review from current publication');
select prelaunch_publication_action('set_publication',jsonb_build_object('id',:'app','paused',false,'expectedVersion',6));
select test_assert((prelaunch_application(:'app')->'publication'->>'publicVisible')::boolean,'An explicitly resumed approved and reinstated listing becomes public');
select test_assert((select count(*) from notifications where kind='publication_reinstated')=1,'Reinstatement sends one owner outcome notification');

select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000003',true);
select prelaunch_publication_action('moderate_publication',jsonb_build_object('id',:'app','suspended',true,'reason','First concern in concurrent moderator scenario.','expectedVersion',7));
select prelaunch_publication_action('moderate_publication',jsonb_build_object('id',:'app','suspended',false,'reason','First concern was resolved by another moderator.','expectedVersion',8));
select prelaunch_publication_action('moderate_publication',jsonb_build_object('id',:'app','suspended',true,'reason','New independent concern R2 requires a fresh decision.','expectedVersion',9));
select test_stale(format($q$select prelaunch_publication_action('moderate_publication','{"id":"%s","suspended":false,"reason":"A stale reviewer intended to clear the earlier concern.","expectedVersion":8}')$q$,:'app'),'A stale moderator cannot clear a newer independent suspension');
select test_assert(prelaunch_application(:'app')->'publication'->>'moderationReason'='New independent concern R2 requires a fresh decision.','A rejected stale moderator preserves the newer suspension note');
select test_assert((prelaunch_application(:'app')->'publication'->>'version')::integer=10,'A rejected stale intent preserves the current concurrency version');
select test_denied(format($q$select marketplace_action('moderate','{"id":"%s","status":"approved"}')$q$,:'listing'),'The legacy moderation RPC cannot bypass publication policy');
select test_denied(format($q$select marketplace_action('toggle_listing','{"id":"%s"}')$q$,:'listing'),'The legacy availability toggle cannot drift publication state');

select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000001',true);
select prelaunch_publication_action('set_publication',jsonb_build_object('id',:'app2','paused',true,'expectedVersion',1));
set local role anon;select set_config('request.jwt.claim.sub','',true);
select test_assert((select count(*) from storage.objects where bucket_id='charger-drafts')=0,'No new public photo signing is eligible when every referencing listing is hidden');
select test_assert(prelaunch_listing(:'listing') is null and prelaunch_listing(:'listing2') is null,'Both suspension and host pause hide public detail payloads');
set local role authenticated;select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000001',true);
select test_assert((select count(*) from storage.objects where bucket_id='charger-drafts')=1,'The owner retains private evidence access while publication is hidden');
select test_assert((select count(*) from charger_listings where id=:'listing')=1,'The owner retains their private historical listing row');
select test_denied('update listing_publications set admin_suspended=false','Owners cannot clear moderation by direct table update');
select test_denied(format($q$insert into listing_publication_events(application_id,actor_id,event,reason) values('%s','40000000-0000-4000-a000-000000000001','host_resumed','forged')$q$,:'app'),'Owners cannot forge publication history directly');
select test_denied('delete from listing_publication_events','Publication history cannot be deleted by an ordinary owner');
select test_rejected($q$select prelaunch_publication_action('unknown_publication','{}')$q$,'Unknown publication actions are rejected');
select test_rejected(format($q$select prelaunch_publication_action('set_publication','{"id":"%s","expectedVersion":10}')$q$,:'app'),'A missing explicit desired host state is rejected');
select test_rejected(format($q$select prelaunch_publication_action('set_publication','{"id":"%s","paused":"false","expectedVersion":10}')$q$,:'app'),'String flags cannot masquerade as publication booleans');
select test_rejected(format($q$select prelaunch_publication_action('set_publication','{"id":"%s","paused":null,"expectedVersion":10}')$q$,:'app'),'Null desired publication states are rejected');
select test_rejected(format($q$select prelaunch_publication_action('set_publication','{"id":"%s","paused":true}')$q$,:'app'),'A missing concurrency token is rejected');
select test_rejected(format($q$select prelaunch_publication_action('set_publication','{"id":"%s","paused":true,"expectedVersion":1.5}')$q$,:'app'),'Fractional concurrency tokens are rejected');
select test_rejected(format($q$select prelaunch_publication_action('set_publication','{"id":"%s","paused":true,"expectedVersion":0}')$q$,:'app'),'Nonpositive concurrency tokens are rejected');

select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000003',true);
select set_config('request.jwt.claims','{"aal":"aal1"}',true);
select test_assert((select count(*) from storage.objects where bucket_id='charger-drafts')=0,'An AAL1 administrator cannot sign hidden host photos');
select test_assert((select count(*) from listing_publication_events)=0,'An AAL1 administrator cannot read hidden host publication history');
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select test_assert((select count(*) from storage.objects where bucket_id='charger-drafts')=1,'MFA administrators retain private photo evidence access');
select test_assert((select count(*) from listing_publication_events where application_id=:'app')=9,'Only genuine publication intent changes append audit history');
select test_assert((select count(*) from notifications where recipient_id='40000000-0000-4000-a000-000000000003' and kind in ('publication_suspended','publication_reinstated'))=0,'Moderation outcomes belong to the host inbox rather than administrator recipients');
select test_rejected(format($q$select prelaunch_publication_action('moderate_publication','{"id":"%s","suspended":false,"reason":"short","expectedVersion":10}')$q$,:'app'),'Moderation requires an actionable reason of at least ten characters');
select test_rejected(format($q$select prelaunch_publication_action('moderate_publication','{"id":"%s","suspended":false,"reason":"%s","expectedVersion":10}')$q$,:'app',repeat('x',1501)),'Oversized moderation evidence is rejected');
select test_denied('update listing_publications set host_paused=false','Even administrators use the controlled state-transition RPC');
select test_denied('delete from listing_publication_events','Even administrators cannot erase publication audit events through direct API writes');
select prelaunch_publication_action('moderate_publication',jsonb_build_object('id',:'app','suspended',false,'reason','The new concern was resolved under a current decision.','expectedVersion',10));
select test_assert((prelaunch_application(:'app')->'publication'->>'publicVisible')::boolean,'A current moderation decision can reinstate an otherwise approved and unpaused listing');
select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000001',true);
select test_assert(exists(select 1 from jsonb_array_elements(export_account()->'applications') a where a->>'id'=:'app' and (a->'publication'->>'version')::integer=11),'Owner account exports include the current publication state');
select prelaunch_publication_action('set_publication',jsonb_build_object('id',:'app','paused',true,'expectedVersion',11));

reset role;
insert into bookings(id,driver_id,listing_id,starts_at,ends_at,status,payment_status,total_paise,deposit_paise,commission_paise,deposit_percent,commission_percent)
 values('42000000-0000-4000-a000-000000000001','40000000-0000-4000-a000-000000000002',:'listing',now()-interval '2 days',now()-interval '2 days'+interval '2 hours','completed','paid',20000,6000,0,30,0);
insert into charger_listings(id,host_id,name,city,area,public_lat,public_lng,description,access_conditions,slot_minutes,slot_price_paise,status)
 values('43000000-0000-4000-a000-000000000001','40000000-0000-4000-a000-000000000001','Unlinked legacy approved fixture','Pune','Legacy district',18.52,73.85,'Legacy row without a reviewed v2 host application.','Coordinate entry with the host.',120,20000,'approved');
set local role anon;select set_config('request.jwt.claim.sub','',true);
select test_assert(not is_listing_public('43000000-0000-4000-a000-000000000001'),'Missing reviewed v2 application state fails closed for legacy approved rows');
select test_assert((select count(*) from charger_listings where id='43000000-0000-4000-a000-000000000001')=0,'Legacy approved status alone no longer grants public row access');
select test_assert(prelaunch_listing('43000000-0000-4000-a000-000000000001') is null,'Legacy status alone cannot produce public detail payloads');
set local role authenticated;select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000002',true);
select test_assert((select count(*) from charger_listings where id=:'listing')=1,'A driver retains authorized historical booking access to a now hidden listing');
select test_assert(prelaunch_listing(:'listing') is null,'Historical booking access never turns a hidden listing into a public detail response');
select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000004',true);
select test_assert((select count(*) from charger_listings where id=:'listing')=0,'An unrelated member has no access to a hidden historical listing');
select test_assert((select count(*) from listing_publications)=0,'An unrelated member cannot inspect publication state after repeated moderation');
select test_assert((select count(*) from notifications where kind in ('publication_suspended','publication_reinstated'))=0,'An unrelated account cannot see publication outcome notifications');

reset role;update profiles set is_admin=false where id='40000000-0000-4000-a000-000000000003';
set local role authenticated;select set_config('request.jwt.claim.sub','40000000-0000-4000-a000-000000000003',true);
select set_config('request.jwt.claims','{"aal":"aal2"}',true);
select test_assert((select count(*) from listing_publications)=0,'Revoking the administrator flag immediately hides publication notes');
select test_assert((select count(*) from listing_publication_events)=0,'Revoking the administrator flag immediately hides publication history');
select test_denied(format($q$select prelaunch_publication_action('moderate_publication','{"id":"%s","suspended":true,"reason":"Revoked operator cannot intervene","expectedVersion":12}')$q$,:'app'),'A revoked administrator cannot mutate publication even with AAL2');
reset role;
select test_assert((select rowsecurity from pg_tables where schemaname='public' and tablename='listing_publications'),'Publication state is protected by RLS');
select test_assert((select rowsecurity from pg_tables where schemaname='public' and tablename='listing_publication_events'),'Publication history is protected by RLS');
select test_assert(not has_function_privilege('anon','public.prelaunch_publication_action(text,jsonb)','EXECUTE'),'Publication mutation is not executable anonymously');
select test_assert(not has_function_privilege('service_role','public.prelaunch_publication_action(text,jsonb)','EXECUTE'),'Publication workflow does not expose a service-role mutation shortcut');
rollback;
