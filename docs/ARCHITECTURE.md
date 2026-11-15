# Architecture

VoltNest remains a Next.js App Router monolith with TypeScript, Tailwind, reusable Radix/shadcn-style controls, Leaflet/OpenStreetMap, Zod, Supabase and a separately selected SQLite simulator. No microservices, paid map API, live charging gateway or job queue is added.

## Runtime boundaries

`APP_MODE=preview` is a read-only prelaunch experience with no fictional live locations and no accepted personal-data writes. `APP_MODE=demo` is the explicitly fictional, per-browser server SQLite simulator. `APP_MODE=supabase` uses real Auth/PostgreSQL/Storage and production prelaunch workflows. Production must select a mode explicitly and never falls back when backend credentials fail.

All real reservations, payments and charging-session writes remain disabled by HTTP allowlists and the upgraded SQL boundary. The booking simulator stays available for development QA. New policy defaults have zero commission; historical financial snapshots and ledger entries are preserved.

## Data and interfaces

Normal authenticated operations use the user's verified session with RLS and targeted RPCs. Public discovery uses paginated queries and individual listing lookups; applications use partial JSON draft details separate from strict published charger specifications. Approved listings carry weekly IST schedules and sanitized photo references. Server-signed links do not make a pending image publicly authorized.

`prelaunch_dashboard` serves only caller-owned data or MFA-authorized admin queues. `prelaunch_action` validates lifecycle and ownership; administrative reviews require a separately provisioned admin flag and AAL2. Saved chargers and privacy requests are normalized tables with RLS. Legacy snapshots/unsafe generic access are restricted by the additive migration.

A narrow server-only service client handles validated anonymous lead submission and sanitized photo writes. Lead submissions require CAPTCHA and durable source/global rate checks. Authenticated uploads reserve durable account/global object, byte, rate and concurrency budgets before body reading or image processing; bounded lazy cleanup uses exclusive deletion claims and the Storage API. Both boundaries enforce exact origin and body limits. Ordinary profile/application/review operations do not use service privileges.

## Advertising

AdSense is an optional public-content adapter. Configuration and visitor consent gate the provider; failures close the gate. No ad script belongs in private, transactional, or simulator screens. Advertising never affects charger ranking or commission. See ADVERTISING.md for the provider/consent activation gates.

## Verification boundary

Unit and SSR tests cover configuration, security helpers, image sanitation, zero-commission prices and product UI. Playwright covers desktop/mobile simulation and credential-free prelaunch. Disposable PostgreSQL tests execute migration/RLS/RPC workflows, including upgrade preservation. Actual hosted email/Auth/Storage, advertising approval and production operating policies remain separate activation work.
