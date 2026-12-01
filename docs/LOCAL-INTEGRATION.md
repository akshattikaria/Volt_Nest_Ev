# Local Supabase integration tests

`npm run test:integration` starts a disposable local Supabase project, applies all migrations, captures authentication email in Mailpit, runs Playwright against Auth/PostgreSQL/Storage, and stops its dedicated project.

## Requirements

Use Node 24, npm, local Docker, and Playwright Chromium. The runner pins Supabase CLI 3.0.0 and excludes optional studio/analytics/realtime/image-transform services. Reserve sufficient storage for the official database and Storage images, their expanded layers, and Docker's storage driver overhead.

The dedicated project is `voltnest-it`. Ports are API 54331, PostgreSQL 54332, local email capture 54334, and Next.js 3003. The runner refuses an existing integration database. Settings and logs live under ignored `node_modules/.cache/voltnest-integration`. Test actors use generated `example.invalid` addresses and generated passwords, with email delivered to local capture.

```bash
npm ci
npx playwright install --with-deps chromium --only-shell
npm run test:integration
```

An installed Chromium can be selected with `PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/chromium`. Run browser suites sequentially because Next.js uses a development lock. The integration command supplies local test configuration in memory. Custom SMTP or send-email hooks are refused.

## Managed cloud execution

A proxy-managed Docker runtime can route BusyBox health probes through its outbound proxy. When that prevents the container's own loopback health request, the runner supports `VOLTNEST_LOCAL_HEALTH_CHECKS=1`. This selects direct loopback probes for the dedicated local Auth and Storage services. Outbound service requests use the configured proxy and TLS verification.

This cloud workspace also uses writable locations for npm and CLI state.

```bash
SUPABASE_HOME=/workspace/.voltnest-supabase \
  npm_config_cache=/workspace/.voltnest-npm-cache \
  PLAYWRIGHT_CHROMIUM_PATH=/usr/bin/chromium \
  VOLTNEST_LOCAL_HEALTH_CHECKS=1 npm run test:integration
```

## Service journeys

A standalone regression verifies recovery after a remotely revoked browser session. The serial account/application suite then covers five workflows.

1. Email confirmation, recovery, sign-in, changed-password enforcement, refresh, and profile persistence in another browser context.
2. Partial host drafts, image sanitization and private access, genuine administrator TOTP, reviews, publication, and private notifications.
3. Independent administrator queues, retained filters, role revocation, interests, and recovery from delayed or failed requests.
4. Listing pause/resume, suspension/reinstatement, reapproval, bookmarks, stale versions, and private/public Storage behavior.
5. Upload budgets, exact submitted-review versions, midnight schedule boundaries, and discovery above the historical price ceiling.

The application exercises the Supabase account/application backend. Charging payments and reservations are simulated through the separate demo runtime.

## Logs and cleanup

CLI output can contain local privileged keys. The runner captures start/status output in ignored files with restrictive permissions and prints a short redacted diagnostic selection on failure. Keep codes, verifiers, tokens, passwords, and full callback URLs private when diagnosing Auth.

The runner stops only the dedicated `voltnest-it` project with disposable state. An interrupted process may require deliberate cleanup before rerunning. Preserve unrelated Docker containers and projects.

## Results and troubleshooting

Current results live in [PROGRESS.md](PROGRESS.md). Historical PR checks passed five journeys, while a later merge check failed recovery and skipped its four dependent journeys. The portfolio release corrects proxy ordering for a demonstrated revoked-session failure and adds a service regression. The final standard local run passed all six journeys in 2.0 minutes, including both the original recovery flow and the new regression, with zero skips. It exercised actual Auth, PostgreSQL, Storage, Mailpit, and administrator MFA using the documented cloud settings. The historical CI failure cause remains unproven.

Distinguish image downloads, unpacking/storage limits, Docker permissions, and container health-check failures from executed application assertions. A failed service prerequisite produces no passing integration result. In a proxy-managed environment, inspect the reported health-check target and the service's local networking configuration before changing provider access. Keep TLS and artifact verification enabled.

Successful local integration verifies these service interfaces with generated actors. Hosted SMTP delivery, CAPTCHA configuration, and provider-specific operation need separate validation when those services are configured.
