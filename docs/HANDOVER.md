# VoltNest portfolio handover

Updated 1 December 2026. VoltNest is an EV-charging marketplace engineering portfolio project. The primary demonstration uses fictional locations, isolated browser workspaces, and simulated payments.

## Start here

1. Read [README.md](../README.md) and [AGENTS.md](../AGENTS.md).
2. Use Node 24 and `npm ci`. Copy `.env.example` to `.env.local` and run `npm run dev` in demo mode.
3. Follow `/how-it-works` or the README's driver-to-host walkthrough.
4. Read [PROGRESS.md](PROGRESS.md) for executed checks and outstanding release verification.
5. Run relevant unit, SQL, and browser checks before a release. Browser suites run sequentially.

## Modes

The public portfolio configuration uses `APP_MODE=demo`, `PUBLIC_DEMO=true`, and a generated session secret. Driver and host personas share a browser-isolated SQLite workspace. Production disables administrator impersonation. Private local development can exercise administrator moderation.

`preview` remains a credential-free, read-only presentation mode. `supabase` runs the account/application backend with real Auth, PostgreSQL, private Storage, and administrator MFA. That backend has a dedicated local integration suite and closes charging reservation/payment writes.

Demo data is temporary. Host restarts and workspace expiry can reset it. Use fictional information. Preserve source, configuration, and test evidence in Git, and keep secret values in provider settings.

## Repository and deployment

- Source repository is https://github.com/akshattikaria/Volt_Nest_Ev.
- Existing Render address is https://voltnest-demo.onrender.com.
- Existing Render service is https://dashboard.render.com/web/srv-dbb6073l550s73cgbmhg.
- Existing Blueprint is `exs-dbb5vsmi0phs73f34fu0`.
- The last recorded public deployment was commit `0d9b836dc5ae30a380b90b449d546ecab0367c41`, deployment `dep-dbte80uc6qcc738v5aj0`, verified on 16 November 2026 in preview mode.

The portfolio release prepares an interactive demo deployment. Its public deployment and reachability require fresh evidence. Render service automatic deployment is off. Blueprint Auto Sync can apply configuration changes independently, so inspect `render.yaml` before merging. See [DEPLOYMENT.md](DEPLOYMENT.md).

## Recovery regression history

The earlier PR #3 integration run passed five service journeys. The subsequent merge run failed password recovery twice at `e2e-integration/marketplace.spec.ts`, returning `/login?error=confirmation` in place of the reset form. Four dependent journeys were skipped. The portfolio release fixes a demonstrated recovery failure mechanism in proxy ordering. A revoked older session could clear the pending PKCE verifier before code exchange. The callback now exchanges the code first. A new service regression deliberately revokes the browser session during recovery. The complete six-journey local service run passed, including the original recovery journey and the new regression. See the current progress record for all release results. This mechanism has not been established as the historical CI failure cause. [Earlier passing run](https://github.com/akshattikaria/Volt_Nest_Ev/actions/runs/43727055599) · [Failing merge run](https://github.com/akshattikaria/Volt_Nest_Ev/actions/runs/43854953896)

When diagnosing authentication, log only provider error categories/status and the presence of callback/verifier data. Keep codes, verifiers, passwords, tokens, and full callback URLs private.

## Documentation map

- [Architecture](ARCHITECTURE.md) covers runtime and data boundaries.
- [Booking](BOOKING.md) covers simulated booking, pricing, idempotency, and concurrency.
- [Database](DATABASE.md) lists all ten migrations through `202611140003_readiness.sql`.
- [Local integration](LOCAL-INTEGRATION.md) covers the disposable Supabase suite.
- [Security](SECURITY.md), [uploads](UPLOADS.md), and [demo resources](DEMO-RESOURCES.md) describe limits and permissions.
- [Roadmap](ROADMAP.md) defines portfolio completion criteria.
- November audit and remediation reports retain historical findings and test evidence.
