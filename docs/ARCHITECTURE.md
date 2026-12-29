# Architecture

VoltNest is a Next.js App Router monolith with TypeScript, React, Tailwind, Radix controls, Leaflet/OpenStreetMap, Zod, Supabase, and a separately selected SQLite simulator. The portfolio release emphasizes reproducible booking workflows and database-backed authorization.

## Runtime boundaries

`APP_MODE=demo` selects fictional, per-browser SQLite workspaces with signed role sessions. Visitors can try driver and host journeys without an account. Administrator personas require private non-production development. Production demo processes require a generated `SESSION_SECRET`.

`APP_MODE=preview` selects read-only presentation and content. `APP_MODE=supabase` selects the Auth/PostgreSQL/Storage backend with account, host-application, moderation, publication, and notification workflows. Production requires an explicit selection. Backend configuration failures produce errors.

The Supabase API and upgraded SQL boundary close charging reservations, payment collection, and charging-session writes. The portfolio booking engine runs in the simulator. Prospective simulator policies use zero commission and preserve historical financial snapshots.

## Data flow

The server verifies the runtime and session before selecting a repository implementation. Demo allocation creates a bounded SQLite workspace tied to a signed browser cookie. Booking changes and related ledger/refund records commit together. Write transactions and interval overlap triggers protect concurrent slot allocation. Signed simulated gateway events use idempotency keys to handle retries.

Supabase operations use the caller's verified session with RLS and targeted RPCs. Public discovery uses paginated queries and individual listing lookups. Applications store incomplete drafts separately from strict published specifications. Approved listings carry weekly IST schedules and sanitized photo references.

`prelaunch_dashboard` serves caller-owned data or MFA-authorized administrator queues. `prelaunch_action` enforces lifecycle and ownership. Administrator reviews require a provisioned admin flag, AAL2, and the exact submitted application version. Saved chargers, notifications, and privacy requests have database authorization.

A narrow server-only service client handles validated anonymous submissions and sanitized photo writes. Uploads reserve durable account/global count, bytes, rate, and concurrent-processing budgets before body reading or image decoding. Cleanup uses exclusive deletion claims and the Storage API. Request boundaries enforce origin and body limits.

## Naming

The project started as a startup idea, and some internal names still say so: the `prelaunch_*` database functions, the `waitlist` table and the `e2e-prelaunch` suite. In this codebase `prelaunch` means the Supabase account backend with bookings closed, and `waitlist` means the interest-form demo. Applied migrations are never edited, so the names stay stable.

## Tradeoffs

- SQLite makes the fictional demo easy to run and gives each browser an isolated workspace. Its server files are disposable and tied to the host filesystem.
- Supabase supplies real account identity, RLS, RPCs, and private object storage for the backend showcase. Local integration tests validate those actual service interfaces.
- Lazy transactional cleanup keeps the simulator independent of a scheduler. Expired allocations and orphaned uploads can occupy capacity until another relevant request triggers cleanup.
- A monolith keeps deployment and reproduction manageable while retaining explicit runtime and privilege boundaries.

## Verification

Vitest checks configuration, domain transitions, security, sanitation, resource budgets, and server-rendered UI. Playwright covers desktop/mobile simulation and read-only presentation. Disposable PostgreSQL tests execute migrations, authorization, RPCs, upgrade preservation, and concurrent upload admission. The dedicated Supabase suite exercises actual Auth, Storage, PostgreSQL, MFA, and local email capture. Current outcomes live in [PROGRESS.md](PROGRESS.md).
