# VoltNest

A commission-free, prelaunch peer-to-peer EV charging product for India. VoltNest connects drivers with independent charger hosts; it does not own, install, operate or certify chargers, or supply electricity.

## Release status

**v2 is a prelaunch product, not a live charging launch.** The public service at https://voltnest-demo.onrender.com was verified in credential-free preview mode during the November audit. Render Free can sleep and return temporary wake-up responses. Audit fixes are prepared on a separate review branch; no live deployment is performed as part of those fixes. No Supabase, advertising, mail or payment account is created by running the code.

Three explicit runtimes share the existing Next.js application:

| APP_MODE   | What works                                                                                                                                                             | Persistence                                                                                               |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `preview`  | Finished public prelaunch site, maps, search UI, original guides, FAQ, terms and privacy. Account/lead forms clearly remain closed.                                    | No user data is accepted. No fictional chargers are presented as real.                                    |
| `demo`     | Fictional driver/host booking simulator: holds, deposits, balance, check-in, sessions, receipts, cancellation/refund and local admin moderation.                       | Server SQLite isolated per signed browser workspace. Development/test data only.                          |
| `supabase` | Real accounts, recovery, host applications, private photos, weekly schedules, review feedback, saved chargers, privacy requests, protected admin and durable waitlist. | Supabase PostgreSQL/Auth/Storage after configuration and all migrations. Real reservations remain closed. |

Missing configuration never silently changes production into demo mode. A production server requires APP_MODE explicitly. Development without an env file defaults to the existing simulator.

## Business model

VoltNest charges **zero booking commission**. When reservations eventually launch, drivers will pay charging hosts directly. This release collects no real charging payments or deposits and makes no external-payment verification claim. The simulator retains its explicitly fictional deposit/balance journey with a 0% commission default; historical snapshots are not rewritten.

Optional Google AdSense banners are prepared on substantive home/guide content only. Ads are off by default and require valid configuration, a privacy contact, publisher approval, and configured Google consent handling. Advertising is not guaranteed income. No banners are placed in accounts, forms, admin, maps, booking or demo screens.

## Run without external accounts

Requires Node 24 (24.19.0 used for verification) and npm. No paid infrastructure is needed.

```bash
npm ci
cp .env.example .env.local
npm run dev
```

Open http://localhost:3000. The example selects `APP_MODE=preview`. To use the full fictional simulator, change it to `APP_MODE=demo` and restart. Driver/host roles are available at `/login`; administrator personas are available only in private non-production development. One person can switch roles within their isolated demo workspace.

```bash
APP_MODE=preview npm run build
APP_MODE=preview npm start
```

A production-built simulator additionally requires a random `SESSION_SECRET`; it always disables public administrator impersonation. SQLite files are not durable production storage.

Demo workspaces have bounded allocation, storage and lifetimes. See [simulator resource limits](docs/DEMO-RESOURCES.md); use a fresh temporary `DEMO_DATA_DIR` for repeated automated browser runs so old test workspaces do not consume the active budget.

## Product workflows

- Driver: register/confirm email, sign in, recover/reset password, update interests, filter/bookmark discovery, save approved chargers, export account information, withdraw waitlist consent and request deletion.
- Host: save an incomplete application, add sanitized private photos, choose approximate location and weekly IST schedules, submit, read review reasons, revise/resubmit, and track approval.
- Admin: use an operator-provisioned account, enroll/verify TOTP at `/account/security`, search the review queue, request changes/approve/reject with reasons, and process privacy requests. Approval concerns listing content, not electrical safety certification.
- Production prelaunch rejects booking, payment and charging-session writes at both HTTP and database boundaries. The original simulator is intentionally separate.

## Tests

```bash
npm run typecheck
npm run lint
npm test
APP_MODE=preview npm run build
npx playwright install --with-deps chromium
npm run test:e2e
npm run test:prelaunch
npm run test:db
```

Run browser suites sequentially; Next development uses a project lock. Database tests use a disposable local Docker PostgreSQL instance, never a hosted URL. They verify the original migration behavior, then apply v2 and test the upgraded policies and workflows. See [verification and remaining gates](docs/PROGRESS.md).

## Configure real prelaunch later

See [setup and launch gates](docs/V2-SETUP.md), [database instructions](docs/DATABASE.md), [advertising](docs/ADVERTISING.md), and [deployment](docs/DEPLOYMENT.md). Real email delivery, CAPTCHA, Supabase Storage HTTP behavior and AdSense approval cannot be certified without configuring those services. Do not activate public signup merely because a build passes.

`.env.example` contains placeholders only. Never commit `.env.local`, service keys, database files or session cookies. Ordinary user operations use RLS; the limited server-only privileged client is used for validated lead submissions and sanitized image storage.

## Stack and maintenance

Next.js App Router, TypeScript, React, Tailwind, Radix/shadcn-style primitives, Supabase, Leaflet/OpenStreetMap tiles, Zod, Vitest and Playwright. Prices use integer paise; schedules use Asia/Kolkata. Dependencies are locked in `package-lock.json`.

No production deployment, paid service, live gateway, payout, advertiser portal, charger hardware integration or background marketing email system is introduced by this release. The weekly maintenance checklist is in [operations](docs/V2-SETUP.md).

## Account notifications and service integration tests

Signed-in Supabase users have a private `/notifications` inbox and unread bell. Application submissions and privacy requests notify administrators; review outcomes notify the owner. Administrative inbox data requires MFA. Read controls, cursor pagination and event deduplication are enforced by the database. See [notification behavior and privacy](docs/NOTIFICATIONS.md).

`npm run test:integration` starts an isolated, disposable local Supabase project with real Auth, PostgreSQL, Storage and Mailpit email capture, then runs browser/API journeys. It requires Docker, Playwright Chromium and enough disk for the full service images. It never uses a hosted project or real email recipients. The CI workflow runs this suite separately from the fast unit/database checks. See [local integration instructions](docs/LOCAL-INTEGRATION.md).

Notification email templates are prepared but no notification sender is active. Authentication email tests use local capture only. No real reservation, payment or advertising activation is introduced by this sprint.

Administrative application, privacy and waitlist queues have independent pagination and filters. Reviews retain the applied view, and account history shows the operator's recorded privacy outcome. Search links recover from stale page numbers; confirmation errors appear inside their dialog; keyboard users can skip repeated navigation and dismiss the mobile menu. See [workflow reliability](docs/RELIABILITY.md).

Hosts can pause a published listing; MFA-authorized administrators can independently suspend and reinstate it with a recorded reason. Editing and approval retain those decisions. Versioned actions prevent stale changes, and hidden listings leave public discovery, detail pages, saved-list details and new photo signing. See [listing publication and privacy limits](docs/PUBLICATION.md).

The [November audit](docs/AUDIT-2026-11-14.md) records the original findings. The [fix report](docs/AUDIT-FIXES.md) tracks remediation and executed checks. New Supabase releases require all ten migrations in [DATABASE.md](docs/DATABASE.md); readiness rejects an older schema. Photo uploads are budgeted, reviews require the exact submitted version, and sensitive links load a fresh browser document before showing forms.
