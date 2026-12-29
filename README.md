# VoltNest

A full-stack EV-charging marketplace portfolio project built with Next.js, TypeScript, PostgreSQL/Supabase, and SQLite. Explore fictional charging locations, reserve a time slot, simulate payment, switch to the host role, and complete a charging session.

**[Open the live demo](https://voltnest-demo.onrender.com/how-it-works)** · no sign-up needed

> The demo runs on free hosting that sleeps when idle, so the first page can take up to a minute to load. After that it is quick. The recording below shows the whole journey in 20 seconds.

![Recording: a driver reserves and pays for a slot, then the host checks them in, completes the session and opens the receipt](docs/screenshots/demo.gif)

The project began as a startup idea and is now an engineering case study in booking correctness, database authorization, and reliable user workflows. All charging locations and transactions in the public demo are fictional.

## Explore the project

- The interactive walkthrough lives at [`/how-it-works`](https://voltnest-demo.onrender.com/how-it-works).
- Driver and host personas are available at `/login` in demo mode. Each browser receives an isolated workspace.
- Administrator tools are available in private local development. The public demo supports driver and host roles.
- The deployed version and the latest checks are recorded in [PROGRESS.md](docs/PROGRESS.md).

![Fictional charger discovery with city, vehicle, and connector filters](docs/screenshots/discovery.png)

![A simulated booking with payment and session information](docs/screenshots/booking.png)

## Run locally

Use Node 24 and npm. The CI and Render configurations pin Node 24.19.0. Demo mode runs with local SQLite and requires no provider account.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. The environment example selects `APP_MODE=demo`. Keep the browser open while switching personas so both roles share the same simulated bookings.

### Five-minute walkthrough

1. Open `/login` and choose **Continue as driver**.
2. Open **The Green Courtyard** in Mumbai, choose tomorrow's **06:00 – 08:00** slot, and reserve it.
3. Accept the simulation terms, pay the simulated deposit, then pay the remaining balance. Keep the six-digit booking code.
4. Use **Switch demo role to continue the journey** on the booking page and choose **Continue as host**. The same booking opens in the host role.
5. Enter the booking code, simulate arrival, start the charging session, and complete it.
6. Open the transaction receipt. Try a second booking to explore failed payments, retries, cancellation, and refunds.

The walkthrough uses generated demo records and simulated payment events. Schedules use Asia/Kolkata and prices use integer paise. Demo workspaces expire and can be reset by host restarts.

### Production build

```bash
APP_MODE=demo npm run build
APP_MODE=demo PUBLIC_DEMO=true APP_ORIGIN=http://localhost:3000 \
  SESSION_SECRET="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))')" \
  npm start
```

Production demo sessions require `SESSION_SECRET`. Set a stable generated value through the hosting provider's secret settings for a deployment. The Render configuration generates one automatically. The server binds to `0.0.0.0` and uses the platform's assigned port. See [deployment](docs/DEPLOYMENT.md).

## Features and runtime modes

| Mode       | Purpose                                                                                                                         | Storage and authentication                                            |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| `demo`     | Portfolio booking simulator with discovery, role switching, holds, simulated deposits/balances, check-in, receipts, and refunds | SQLite per signed browser workspace with bounded storage and lifetime |
| `preview`  | Read-only presentation and content without accepting account or lead submissions                                                | Credential-free                                                       |
| `supabase` | Account and host-application backend with private photos, reviews, publication controls, notifications, and privacy workflows   | Supabase Auth, PostgreSQL RLS/RPCs, and private Storage               |

Production requires an explicit mode. In Supabase mode, charging reservations and payment/session mutations are closed through both HTTP and database checks. The account and application flows have a dedicated local integration suite using actual Auth, PostgreSQL, Storage, and captured email. See [integration testing](docs/LOCAL-INTEGRATION.md) and [database setup](docs/DATABASE.md).

## Architecture

```mermaid
flowchart TD
  Browser[Browser and role-based UI] --> App[Next.js App Router and API]
  App --> Context[Verified runtime and session context]
  Context --> Demo[Demo booking engine]
  Demo --> SQLite[(Browser-isolated SQLite)]
  Demo --> Gateway[Signed simulated payment events]
  Context --> Auth[Supabase Auth]
  Context --> RPC[PostgreSQL RLS and RPCs]
  Context --> Storage[Private image storage]
  RPC --> DB[(PostgreSQL)]
```

React, Tailwind, and Radix components provide the interface. Leaflet uses OpenStreetMap tiles for location browsing. Zod validates application inputs. Server-only modules handle sessions, image processing, privileged operations, and simulated payment signatures. The [architecture notes](docs/ARCHITECTURE.md) describe the data boundaries.

## Engineering decisions

- **Booking correctness lives in storage.** SQLite transactions and overlap triggers protect concurrent reservations. PostgreSQL uses row locking and interval exclusion constraints in its booking schema. Adjacent slots can coexist. [Booking contract](docs/BOOKING.md)
- **Payment retries preserve the original result.** Signed simulated events bind the amount, booking, stage, and idempotency key. Recorded financial snapshots retain their original prices and cancellation rules. [Booking contract](docs/BOOKING.md)
- **Authorization reaches the database.** Supabase policies and RPCs enforce ownership and administrator MFA. Reviews compare the exact submitted version before applying an outcome. [Security](docs/SECURITY.md)
- **Uploads receive capacity before processing.** Account/global byte, object, rate, and concurrency budgets are reserved before expensive body reading or image decoding. Photos are sanitized and access-controlled. [Uploads](docs/UPLOADS.md)
- **A small monolith keeps the project reproducible.** One Next.js app supports the public simulator and the separately configured backend showcase. Unit, SQL, and browser suites exercise these boundaries independently.

## Verify changes

```bash
npm run typecheck
npm run lint
npm test
APP_MODE=demo npm run build
npx playwright install --with-deps chromium --only-shell
npm run test:e2e
npm run test:prelaunch
npm run test:db
npm run test:integration
```

The latest run passed 213 unit tests, 463 PostgreSQL assertions, and 42 desktop/mobile browser cases. Six further journeys run against a real local Supabase stack in GitHub Actions. [PROGRESS.md](docs/PROGRESS.md) records what was run, where, and what was not.

Run browser suites sequentially because Next.js development uses a project lock. Database and Supabase integration suites require local Docker. Use a fresh `DEMO_DATA_DIR` for repeated simulator runs to keep within workspace limits. Installed Chromium can be selected with `PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/chromium`.

## Scope and evidence

The portfolio demonstrates synthetic booking and payment flows plus a separately configured account/application backend. Hosted email delivery, CAPTCHA configuration, and hosted storage require provider-specific validation. The demo uses temporary server storage. Store fictional information while exploring it.

The original security audit and its remediation are retained as historical engineering evidence. The current handover and progress record describe this release. [Audit](docs/AUDIT-2026-11-14.md) · [Remediation](docs/AUDIT-FIXES.md) · [Handover](docs/HANDOVER.md)

## Resume description

Built an EV-charging marketplace prototype with Next.js, TypeScript, Supabase/PostgreSQL, and SQLite, implementing concurrency-safe booking simulation, idempotent payment events, role-based workflows, MFA-protected administration, and automated security and browser testing.

## License

[All rights reserved](LICENSE). You are welcome to read the code and try the demo. Please ask before copying, reusing or selling any of it.
