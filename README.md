# VoltNest

An Indian peer-to-peer EV charging marketplace MVP. Working local driver, host and administrator experiences; server-backed reservations; simulated payments; credential-backed Supabase prelaunch mode.

**No real money, chargers, electricity supply, merchant settlements or payouts.** Local chargers are fictional. Hosts are independent facility operators. VoltNest does not own or install chargers, supply electricity, or employ charger operators. Branding is provisional.

## Access from the ChatGPT workspace

A `localhost:3000` link only works on the machine running the server. It does not open this workspace from your Windows browser. See [preview access and the prepared cloud demo option](docs/PREVIEW-ACCESS.md). No external preview URL has been provisioned.

## GitHub and public demo deployment

Repository: [akshattikaria/Volt_Nest_Ev](https://github.com/akshattikaria/Volt_Nest_Ev). See [GitHub/Render setup, public admin restrictions and update instructions](docs/GITHUB-AND-RENDER.md). Public/production demo deployments offer driver and host testing; administrator functions are restricted to private development.

## Run the demo

Use Node.js **22.13+** (Node 24 recommended). SQLite is built into Node; its experimental warning is expected on some supported versions.

```bash
cd /workspace/voltnest
npm ci
cp .env.example .env.local
npm run dev
```

Open **http://localhost:3000**. `APP_MODE=demo` needs no external account. Development automatically uses a process-local signing key; set a long random `SESSION_SECRET` in `.env.local` for stable sessions or production builds. Generate one with `openssl rand -hex 32`. Never commit it.

Demo data is stored **on the server in `.data/*.sqlite`**, not localStorage. An HTTP-only signed cookie isolates each browser workspace. Driver, host and admin personas share that workspace when switched through `/login`. Signing out discards the browser's workspace link; files remain locally until the operator removes test data. A server restart with the same signing secret preserves access.

## Test this first: one complete booking

1. Open `/login`; choose **Continue as driver**.
2. Explore Mumbai; open **The Green Courtyard**.
3. Choose **tomorrow**, select a slot, and reserve it.
4. Accept the displayed terms and simulate paying the **₹60 deposit** on a **₹200** slot.
5. Note the six-digit check-in code. Pay the **₹140 balance**.
6. Use **Switch demo role**, choose **host**, and open the reservation.
7. Enter the driver's code and **simulate arrival**, then start and complete charging.
8. Open the receipt. Estimated host earnings: **₹176**; estimated VoltNest commission: **₹24**.

Demo arrival explicitly bypasses the calendar, allowing future sessions to be tested now. It still requires full payment, listing ownership and the correct code. Supabase check-in enforces the actual reserved time.

Also try failed/cancelled checkout, replaying a duplicate callback after a failed payment, early cancellation, host failure and refund, Pune's manual approval, pausing a charger, submitting a new listing, and approving it from the admin persona. Successful payments can be replayed safely from the booking detail page; failed/cancelled callbacks can be replayed from checkout.

## Included

- Next.js App Router, TypeScript, Tailwind 4, shadcn/ui Button foundation, Lucide icons and original local illustrations.
- Responsive discovery with city/search, vehicle, connector, speed, price and host-declared availability filters.
- Leaflet maps and OpenStreetMap tiles, approximate public pins, geolocation that is not persisted.
- Technical fields distinct from descriptions: Type 2 AC, CCS2 DC, LECCS for compatible light vehicles. No household-socket compatibility claims.
- Server-validated future slots, fixed slot pricing, UTC instants and Asia/Kolkata schedules.
- Ten-minute holds, lazy automatic expiry on backend reads/mutations, atomic writes and database overlap protection.
- Signed simulated gateway events, backend verification, idempotency, separate reservation/payment/session states, immutable payment records and auditable receipt ledger.
- Deposit, balance, cancellation, full/partial simulated refunds, no-show grace, host failure, check-in, charging, completion, receipts and dispute flags.
- Driver booking history, host listings and session tools, admin listing moderation, simulated transaction/refund review and waitlist.
- Supabase email/password Auth with confirmation callback, RLS-backed PostgreSQL RPCs and Storage photo uploads. Any signed-in user may drive and host; no self-service admin assignment.
- Consent-based waitlist with validation, email normalization, deduplication, honeypot and basic rate caps.
- Prelaunch defaults and clear fictional/simulation disclosures.

## Pages

| Purpose                            | Route                                                               |
| ---------------------------------- | ------------------------------------------------------------------- |
| Home / discovery / dedicated map   | `/`, `/explore`, `/map`                                             |
| Charger / select slot              | `/chargers/:id`, `/chargers/:id/book`                               |
| Login / register                   | `/login`, `/register`                                               |
| Driver / history                   | `/dashboard`, `/bookings`                                           |
| Checkout / confirmation / check-in | `/bookings/:id/checkout`, `/bookings/:id`, `/bookings/:id/check-in` |
| Receipt                            | `/transactions/:id`                                                 |
| Host / add / edit                  | `/host`, `/host/listings/new`, `/host/listings/:id/edit`            |
| Administrator                      | `/admin`                                                            |
| Prelaunch and information          | `/waitlist`, `/how-it-works`, `/faq`, `/privacy`                    |

## Checks

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
# Optional Docker-backed migration and RLS tests:
npm run test:db
```

Playwright runs Chromium at desktop and Pixel 7 sizes. It uses `/usr/bin/chromium` when present; elsewhere run `npx playwright install chromium`, or set `PLAYWRIGHT_CHROMIUM_PATH`. PostgreSQL tests create their own disposable PostgreSQL 17 container, model Supabase's auth/storage schemas, apply every migration and test RLS with actual `anon`/`authenticated` roles. They do not replace tests against an actual Supabase project and auth/storage services.

Executed results and verification limits are recorded in [docs/PROGRESS.md](docs/PROGRESS.md).

## Supabase setup

See [docs/DATABASE.md](docs/DATABASE.md). Apply the three SQL migrations in filename order to a **fresh project**, or use Supabase CLI migrations. Set:

```dotenv
APP_MODE=supabase
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY
```

Enable email confirmations and configure local/deployed auth redirect URLs. Create an ordinary account, confirm the email and sign in. A person can create listings and book with one identity. Only an authorized database operator can assign `profiles.is_admin=true`. No service-role key is used by this application.

**Supabase has no demo chargers or demo admin login.** Its seed script is intentionally empty. In Supabase mode the application is a prelaunch system with registration, host listing submission, moderation, photo uploads and waitlist. Bookings remain closed by the UI and by the database's `prelaunch=true` default. SQL booking functions exist and are tested in an isolated database; real payments do not exist. Keep real-booking creation disabled.

## Pricing and policy configuration

Local demo environment variables are in `.env.example`; rebuild after changing them. Defaults: 30% deposit, 12% commission, 10-minute hold, 2-hour free cancellation and 15-minute no-show grace. A 50% deposit is supported. Each booking snapshots the policy and price so later configuration changes do not alter an existing quote.

Supabase uses `marketplace_settings`; only the project operator may change it. Backend values are authoritative, and the current production UI intentionally keeps checkout disabled. Metered energy pricing, GST and compliant payment-provider integration require additional work.

## Deploy economically

No deployment has been performed. See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for a manual Vercel + Supabase prelaunch deployment. Vercel cannot provide durable SQLite storage: use Supabase mode there. For a persistent local demo use your laptop or a single Node process with a writable disk. Free service limits and eligibility can change; no paid plan is required to run the local demonstration.

## Limits and next steps

This is a production-oriented prototype, **not a real charging operation ready for public bookings**. See [docs/SECURITY.md](docs/SECURITY.md) and [docs/ROADMAP.md](docs/ROADMAP.md). Key limits: no real payment/settlement provider, charger telemetry, delivered-energy guarantee, identity/KYC verification, safety inspection, emergency support, automated dispute resolution, finalized privacy contact/deletion self-service, or unattended operational support. Daily repeating schedules and a single connector per listing are intentional MVP simplifications. Photo upload currently supports a single cover image.
