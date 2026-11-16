# VoltNest — standalone handover
Updated 16 November 2026. Start here when continuing without the original ChatGPT conversation.

## Your durable copies
- Source, history, tests, migrations and configuration: https://github.com/akshattikaria/Volt_Nest_Ev (private; use your GitHub account).
- Live preview: https://voltnest-demo.onrender.com
- Render service: https://dashboard.render.com/web/srv-dbb6073l550s73cgbmhg
- Render Blueprint: exs-dbb5vsmi0phs73f34fu0 in “My Workspace”.
- Latest deployed application commit: 0d9b836dc5ae30a380b90b449d546ecab0367c41.
- Verified live deployment: dep-dbte80uc6qcc738v5aj0, 16 November 2026.
- Audit fixes merged in PR #2; additional navigation race fixed and merged in PR #3.
- This handover is a documentation-only addition after that deployed commit.

GitHub and Render are separate accounts/services from ChatGPT. Running the existing preview does not require this conversation or a ChatGPT subscription. Their own account, Free-tier quota, inactivity and availability rules still apply. This repository contains no OpenAI API integration required to serve the preview.

Temporary coding-environment files, test screenshots, captured logs and local simulator databases are not durable backups. They are not required to reproduce the application. Preserve anything personally important separately. Secrets and any future hosted database contents belong in the provider accounts/backups, never Git.

## What is live
Render runs one Free Node web service from main, using render.yaml:
- APP_MODE=preview; ADS_ENABLED=false; ADS_CMP_ENABLED=false.
- npm ci --include=dev && npm run build
- bash scripts/start-cloud-preview.sh
- Health: /api/health/ready
- Listens on 0.0.0.0:$PORT; Render supplies the public HTTPS URL.
- Service automatic deployments are off. Blueprint Auto Sync is on and can apply configuration changes independently. Review render.yaml changes before merging.

The live site is a credential-free prelaunch preview. Accounts, waitlist writes and reservations are intentionally closed; no fictional chargers are presented as real locations. Preview does not use a hosted Supabase database. No hosted migrations were applied during this deployment.

The fictional booking simulator remains in the source under APP_MODE=demo. Use it in a development/cloud workspace for driver/host/payment journeys. Its bounded SQLite workspaces are disposable, not production persistence. Public administrator impersonation is restricted. See DEMO-RESOURCES.md and README.md.

Revenue direction: zero booking commission, future advertising. Ads are currently disabled. Payments are simulated only; real reservations/payments are not activated. Hosts provide the charging facilities; VoltNest does not own/install chargers or supply electricity.

## Verification and the unresolved issue
Successful PR #3 CI: https://github.com/akshattikaria/Volt_Nest_Ev/actions/runs/43727055599
- TypeScript, lint and production build passed.
- 202 unit tests; 463 PostgreSQL assertions.
- 24 simulator, 16 preview and 5 full Supabase browser journeys passed.
- The navigation race was reproduced 3/10 before the fix and the unchanged mobile test passed 15 consecutive runs after it.
- Public deployed desktop/mobile checks passed: readiness, price filters, document isolation before waitlist, login/admin restrictions, map tiles, no page errors or ad requests.

IMPORTANT: latest application merge CI https://github.com/akshattikaria/Volt_Nest_Ev/actions/runs/43854953896 is NOT fully green. Application and database jobs passed. The isolated Supabase job failed twice at e2e-integration/marketplace.spec.ts:181: password recovery returned /login?error=confirmation instead of /account/reset-password. Four later serial journeys did not run. The identical source tree passed the earlier PR run. No root cause has been established.

Resolve this before enabling real accounts. Next diagnostic step: capture sanitized provider error code/status and whether a callback code / PKCE verifier exists. Never log codes, verifier values, tokens, passwords or full callback URLs. Inspect src/app/auth/callback/route.ts, authentication() in src/app/api/[...path]/route.ts, src/lib/server/context.ts, src/proxy.ts and the integration harness. Do not claim this is a timeout or fixed without evidence. The public preview keeps authentication closed.

## Continue development without this chat
Use any capable coding environment, another AI coding tool, a collaborator, or a GitHub-connected cloud workspace. Check the provider's free allowance before creating resources; a Codespace is optional, not required for hosting.

1. Clone this repository; start from current main. Read AGENTS.md, this handover and README.md.
2. Use Node 24.19.0 (the tested CI/Render version); run npm ci.
3. Copy .env.example to .env.local. Keep APP_MODE=preview initially. Placeholders only are committed.
4. Run npm run dev. A cloud IDE must forward port 3000; its localhost URL is not your laptop's URL.
5. For simulation change APP_MODE=demo; read README.md for role access and SESSION_SECRET requirements. Keep data separate from real users.
6. Run npm run typecheck, npm run lint, npm test and APP_MODE=preview npm run build.
7. Browser suites: npm run test:e2e and npm run test:prelaunch. Install Playwright Chromium first. Use a fresh temporary DEMO_DATA_DIR for repeated simulator tests.
8. Docker-capable environments can run npm run test:db and npm run test:integration. The latter uses isolated local Supabase Auth/Postgres/Storage/email capture; it must not target a hosted project.
9. npm run test:public is the older DEMO-mode booking verifier. Do not use it on the live PREVIEW service.
10. Work on a branch, review diffs/secrets, run relevant checks, and merge deliberately. Never force-push over existing history.

## Update the website
1. Push reviewed changes to GitHub and merge to main.
2. Open the existing Render service above; confirm branch main, plan Free and preview/ads-off settings.
3. Use Manual Deploy → Deploy latest commit. Do not use Restart service to release new code.
4. Wait until the selected deploy is Live and confirm its Git commit.
5. Visit the public URL and /api/health/ready. Check discovery, navigation, map and protected routes on desktop/mobile. Free services may need time to wake after inactivity.
6. No ChatGPT connection is needed for these dashboard steps.

For real Supabase prelaunch, follow V2-SETUP.md and DATABASE.md. Apply all ten migrations through 202611140003_readiness.sql in order before that mode is deployed, resolve the recovery failure, and configure Auth/SMTP/CAPTCHA/private Storage/operator contact/retention/backups. Keep service-role credentials server-only. Real reservation launch is separate work.

## Documentation map
- ../README.md — installation and modes
- DEPLOYMENT.md and GITHUB-AND-RENDER.md — deployment
- V2-SETUP.md — real-account setup and launch gates
- DATABASE.md and ../supabase/migrations/ — schema, migrations, RLS
- AUDIT-2026-11-14.md and AUDIT-FIXES.md — original audit and remediation
- SECURITY.md, UPLOADS.md, DEMO-RESOURCES.md — security and resource limits
- BOOKING.md — simulator lifecycle
- ADVERTISING.md — future ad setup and consent
- LOCAL-INTEGRATION.md — isolated integration testing
- ROADMAP.md — remaining product work

## Before losing access to a coding subscription
Confirm you can sign in directly to GitHub and Render using your own email and recovery methods. Bookmark this handover and the public URL. Optionally use GitHub Code → Download ZIP for an extra source snapshot, or git clone for full history. Downloading is not needed to keep the site online. Keep provider recovery codes and secrets in your password manager, not this repository.
