# Database setup and boundaries

## Apply the complete migration chain

Use a staging Supabase project first. Apply all files in `supabase/migrations/` in timestamp order:

1. `202610190001_schema.sql` — original profiles, listings, booking simulation, financial history and RLS foundations.
2. `202610190002_rpc.sql` — original transactional marketplace RPCs.
3. `202610190003_storage.sql` — original Storage integration.
4. `202610290001_prelaunch.sql` — additive v2 prelaunch applications, private photo policies, profile interests, saved chargers, privacy requests, protected leads, administrative MFA and revised RPC boundaries.
5. `202611080001_notifications.sql` — recipient-owned notifications and transactional event delivery.
6. `202611110001_admin_queues.sql` — independently paginated administrative queues with bounded queries and administrator MFA.
7. `202611110002_listing_publication.sql` — independent host pause and administrator suspension, versioned publication actions, events and public visibility gates.
8. `202611140001_review_validation.sql` — exact application revision/submission checks, null-safe nested validation, and minute-based midnight schedule bounds.
9. `202611140002_upload_budgets.sql` — atomic photo storage/rate/concurrency budgets, legacy object accounting, and protected orphan deletion claims.
10. `202611140003_readiness.sql` — read-only schema compatibility probe required by the application's readiness endpoint.

Alternatively review the target project and use the Supabase CLI to apply the complete chain. `supabase/config.toml` prepares a disposable local development stack. Never apply only the v2 migration to an empty database: it upgrades the original schema. Never edit an already-applied migration to change production state.

`supabase/seed.sql` deliberately inserts no fictional data. Demo fixtures and identities belong only to the isolated SQLite simulator. **Never run `tests/postgres-bootstrap.sql`, legacy fixtures or policy-test files in a hosted project**; they are disposable PostgreSQL harness facilities, not production initialization.

## What v2 adds

Host applications store partial JSON draft details separately from constrained published charger specifications. The lifecycle is draft, submitted, changes requested, approved or rejected. Reviews retain reasons and revisions; only an authorized review can publish a submitted application. Approved listings carry technical specifications, weekly Asia/Kolkata schedules, approximate location and sanitized photo references. A listing approval concerns content and authorization attestations, not physical electrical verification.

Profile preferences, saved chargers, application reviews and privacy requests are durable, normalized records. Saved charger limits are enforced in the database; account export is caller-scoped. A deletion request creates a review queue, rather than deleting records immediately or claiming deletion has already occurred. Operators must execute the approved data/Storage cleanup and record its outcome under the policy chosen before launch.

New settings default to zero commission and keep `prelaunch=true`. The migration preserves historical booking prices, policy snapshots, ledger rows and earnings instead of recalculating them. Integer paise and UTC `timestamptz` values remain authoritative. Weekly schedule minutes are interpreted in Asia/Kolkata; a fixed slot reserves time, not guaranteed kWh.

## Authorization and public interfaces

Every application table has RLS. Authenticated ordinary operations use verified user sessions and narrowly authorized RPCs with fixed search paths. Public discovery is paginated and exposes approved listing information only; individual listing lookups apply the same public authorization boundary. Draft applications, reviews and private profile details are restricted to their owner or a properly authenticated administrator. Users cannot directly grant themselves privileges or bypass the application review lifecycle.

The upgraded `is_admin()` boundary requires both the separately provisioned profile flag and an AAL2 session, so prior policies that call it also receive the MFA requirement. An authorized project operator may grant the flag to an already verified account UUID:

```sql
update public.profiles set is_admin = true where id = 'VERIFIED_AUTH_USER_UUID';
```

The user must then enroll and verify TOTP at `/account/security`; the flag alone does not authorize administrative reads or mutations. Signup metadata never controls administrator status. Normal user operations must not use service-role credentials.

Anonymous interest submissions do not receive a direct public write RPC. The HTTP route validates consent, CAPTCHA, request origin and body size, derives a salted source hash, and calls a service-only function with persistent rate limits. The server-only privileged key also permits sanitized image writes. It must never be exposed in a NEXT_PUBLIC variable, browser bundle, test fixture or repository. Direct public callers cannot impersonate the trusted submission boundary.

## Photo storage

All **new v2** uploads go to private `charger-drafts` storage. The trusted server decodes and re-encodes accepted static raster files as bounded WebP, removes EXIF metadata and uses owner-prefixed immutable keys. Direct unsanitized client writes are not granted. Owners and MFA-authorized administrators can view draft images through short-lived signed URLs; only image references attached to approved applications and approved listings become eligible for public signing.

Legacy images already stored in the original public `charger-photos` bucket remain to avoid destructive link changes. New authenticated inserts to that legacy bucket are revoked. This compatibility behavior does not make legacy public objects private retroactively. Review existing uploads before real customer acquisition; never upload identity documents, entry codes or sensitive residential information.

Photo admission now reserves worst-case bytes and processing capacity in a service-only transaction before reading or decoding the upload. Existing bucket objects count toward the budget. Bounded lazy cleanup claims only old unreferenced objects; claimed objects cannot be reattached while Storage API deletion is in progress. Referenced draft and published photos are retained. See [upload budgets and cleanup](UPLOADS.md). A broader account-retention policy remains an operator responsibility; deleting object metadata in SQL is not a substitute for deleting the underlying stored object through supported facilities.

Administrator review requests must carry both `expectedRevision` and `expectedSubmissionVersion` from the application shown to the reviewer. Every resubmission increments the submission version, including submissions without edits. Stale decisions return a conflict instead of approving different content. Apply migrations before deploying the new code in Supabase mode; old clients will need to refresh before reviewing. Preview mode requires no database.

## Booking engine and closed write boundary

The legacy simulator schema remains for regression testing and historical data. PostgreSQL's GiST exclusion constraint, row locks and transaction checks protect active `[start,end)` reservations against overlap. The simulator uses immutable policy snapshots, idempotency and append-only financial history. These foundations are not permission to accept real bookings.

The v2 HTTP and SQL boundaries reject booking, payment and charging-session mutations in Supabase mode while the `prelaunch` setting is on, which is the project's permanent configuration. Legacy unrestricted snapshot/availability access is restricted by the upgrade. The selected real-product model is direct payment to hosts; no real deposit, gateway settlement or external payment verification is implemented by this release. See [BOOKING.md](BOOKING.md) for the preserved simulation contract.

## Test and activation boundary

`npm run test:db` uses a disposable local Docker PostgreSQL instance. The harness applies the original migration chain, executes the historical regression assertions inside a rollback transaction, then applies the additive v2 migration and exercises upgraded RLS/RPCs. Upgrade fixtures verify that historical nonzero-commission financial records remain unchanged. It also tests partial drafts, ownership, submission/review, MFA, private photos, saved chargers, privacy actions, interest-form privileges/rate limits and the closed booking/payment write guards.

These tests exercise real PostgreSQL roles, constraints and functions against a Supabase-shaped auth/storage harness. They do **not** test a hosted Supabase Auth server, actual email delivery, CAPTCHA dashboard configuration, or the Storage HTTP service. After secure configuration, verify those services with distinct owner, unrelated-user and MFA-administrator accounts before collecting real data. Keep `marketplace_settings.prelaunch=true` throughout that verification.

## In-app notification migration

Apply `202611080001_notifications.sql` after the existing v2 migration. It adds a private recipient-owned inbox, transactional application/privacy triggers, immutable event deduplication, administrator MFA restrictions, read/pagination RPCs and currently visible notifications in account exports. Existing historical events are not backfilled. No notification email delivery or external webhook is added. The disposable SQL harness also runs `tests/notifications.test.sql`.

## Independent administrative queues

`202611110001_admin_queues.sql` adds `prelaunch_admin_queue` for applications, privacy requests and waitlist entries. Each queue has its own filters, total and page. A short application queue can no longer prevent an operator from reaching older privacy requests or interests. Counts and rows share a stable statement snapshot, deterministic timestamp/UUID ordering and a maximum page size of 50. Stale pages are clamped to the last current page.

The RPC requires both the administrator profile flag and AAL2 on every call. Anonymous, ordinary-user, weak administrator and revoked administrator access are denied. It uses the caller's ordinary session through the server API; no service-role client is needed. Existing dashboard clients remain compatible. `tests/admin-queues.test.sql` exercises independent pagination, literal search, filters, invalid bounds and authorization against disposable PostgreSQL fixtures.
