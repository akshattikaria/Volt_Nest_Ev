# Database setup and boundaries

Use a fresh Supabase project; the migrations assume its standard `auth`, `storage`, `anon`, and `authenticated` facilities already exist. In the SQL editor run `202610190001_schema.sql`, `202610190002_rpc.sql`, then `202610190003_storage.sql`. Prefer a staging project before an actual prelaunch project. Alternatively configure the Supabase CLI and run `supabase db push` after reviewing the target project.

Never run `tests/postgres-bootstrap.sql` in Supabase: it is a disposable plain-PostgreSQL test harness only. `supabase/seed.sql` deliberately inserts nothing. Fictional fixtures and demo identities are isolated in SQLite.

Tables cover profiles, host operator attestations, public listings, connector specifications, weekly availability, slot holds, bookings, policy snapshots, history, charging sessions, simulated payment records, receipt ledger entries with signed amounts, refunds, estimated host earnings, waitlist, listing moderation, and admin audit events.

Money is integer paise. Dates are `timestamptz`; daily schedules use minutes in Asia/Kolkata. Fixed slots reserve time, not kWh. The pricing model column is constrained to `fixed_slot`; future metered pricing should use explicit meter readings and different calculations.

PostgreSQL's GiST exclusion constraint prevents active overlapping `tstzrange` reservations for a listing, even if callers bypass the frontend. RPCs lock the listing for a hold and the booking for payments/transitions. Unpaid holds are expired before reads and mutations; there is no need for daily manual cleanup or a paid cron job. At zero traffic, stale held rows can remain marked held until the next request reconciles them; they cannot block a valid next RPC reservation indefinitely.

All app tables have RLS. Public reads expose approved listing information and anonymous availability ranges without driver identities or booking codes. Profile email is self/admin only. Users cannot directly update any financial tables, policy settings, listing status, or admin flag. Mutation RPCs are security-definer functions with a fixed search path and explicit caller checks. Internal helper functions are not publicly executable. A returned code is visible only to the booking's driver; hosts must ask the driver for it.

Auth users get a profile through a trigger. User metadata never controls administrator status. An authorized project operator may grant admin to a verified UUID:

```sql
update public.profiles set is_admin = true where id = 'VERIFIED_AUTH_USER_UUID';
```

Configure Supabase Auth site URL and allowed redirect URLs, including `http://localhost:3000/auth/callback` in development. Email/password registration requires confirmation. The Next.js proxy refreshes sessions before server rendering and persists refreshed cookies; live session renewal still needs credential-backed Supabase QA.

Storage creates a public `charger-photos` bucket limited to 5 MB JPEG/PNG/WebP uploads. Authenticated users can insert/delete only their own UUID-prefixed object paths. Uploads use random immutable keys. Photos are public; do not upload addresses, identity documents, people without consent or entry PINs. Storage service MIME checking, EXIF removal, image moderation and orphan cleanup should be reviewed before public uploads.

Run `npm run test:db` with Docker to apply migrations to PostgreSQL 17 and test actual role privileges, RLS, residential coordinate rounding, overlap rejection, pricing, payment replay and refunds. The harness mimics Supabase schemas; it does not call the hosted Auth or Storage HTTP services.

Keep `marketplace_settings.prelaunch=true`. The SQL simulator is only an engineering validation tool. Do not turn it into real collection or redistribute third-party charging funds without a compliant provider and legal/tax review.
