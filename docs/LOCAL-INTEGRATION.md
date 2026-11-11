# Actual local Supabase integration tests

`npm run test:integration` starts a disposable local Supabase project, applies every migration, captures authentication email locally, runs Playwright against the real Auth/PostgreSQL/Storage services, and stops only that project. No hosted account, real customer, payment or external mail delivery is used.

## Requirements and scope

Use Node 24, npm, local Docker and Playwright Chromium. The runner pins Supabase CLI 3.0.0 and excludes optional studio/analytics/realtime/image-transform services. It still downloads substantial official database and storage images: provide several GB of free Docker storage. GitHub Actions is the intended alternative when the coding environment or a laptop is too small.

The integration project is `voltnest-it`. Ports are API 54331, PostgreSQL 54332, local email capture 54334 and Next.js 3003. These must be free. The runner refuses to reset an existing integration database and never targets a hosted URL. Test settings are generated under ignored `node_modules/.cache/voltnest-integration`; production configuration and data are unchanged. Custom SMTP/send-email hooks in the source local configuration are refused, so tests cannot accidentally deliver email externally.

```bash
npm ci
npx playwright install --with-deps chromium
npm run test:integration
```

Run browser suites sequentially: Next.js uses a project development lock. The integration command supplies all local test environment values in memory; do not copy a hosted key into these tests.

## What the suite exercises

- Three genuine email-confirmed actors created through the application and actual local Auth service.
- Confirmation and recovery links read from local Mailpit, account login/logout, changed-password acceptance and old-password rejection, genuine token refresh, and profile persistence in a new browser context.
- A partial host draft created through the browser, actual uploaded image decoding and EXIF removal, owner-only Storage signing before moderation, and another user's denied private-image access.
- Actual administrator TOTP enrollment and verification. The admin flag is granted only through a fixture SQL statement inside the dedicated disposable database; users cannot promote themselves through the application.
- Application changes requested, revision, resubmission, approval, and approved-only photo publication.
- Administrator/host notification delivery, AAL1 exclusion for administrator messages, another user's denied read operation, idempotent mark-read and the rendered inbox.
- Backend-backed discovery recovery from stale page URLs, independent administrative privacy/waitlist pages with more than 20 entries, review filters retained after mutation, account interest changes and current-role enforcement. Network-failure and latency injections exercise UI recovery while authentication, storage and database operations still use the actual local services.

The application remains in prelaunch throughout; no charging reservation or payment is enabled. All actors have generated `example.invalid` email addresses and generated test passwords.

## Logs and cleanup

CLI start/status output can contain local privileged keys. It is captured in ignored files with restrictive permissions, never committed or uploaded as CI artifacts. Failures print a short redacted diagnostic selection; inspect local logs privately when more detail is required. The runner's finally block uses `supabase stop --no-backup` for this dedicated project only. An interrupted process may require deliberate cleanup of the `voltnest-it` stack before rerunning.

## Verification boundary

The full suite passed in [GitHub Actions Quality run 42866207443](https://github.com/akshattikaria/Volt_Nest_Ev/actions/runs/42866207443): both integration journeys passed in 42.4 seconds against the actual CLI-managed Auth, PostgreSQL, Storage and Mailpit services. This verifies the account, private photo, genuine administrator MFA, moderation and notification flows listed above. The run also passed the separate quality and PostgreSQL jobs.

The standard command uses current pinned Supabase CLI service images and is the full-stack test. A small environment using Docker's VFS driver may fail while unpacking the large PostgreSQL or Storage images. This is an infrastructure failure, not a passing test or proof that the application is broken.

In the constrained coding environment, the full local image pull failed with `no space left on device`. A separate lean diagnostic started genuine PostgreSQL 17, GoTrue v2.197.0, PostgREST v16.5 and Mailpit v1.31.3, but its initial browser signup failed before confirmation. That custom diagnostic did not pass and is not the verification result. Its metadata-only Storage schema was not a substitute for the real Storage service; the successful standard CI run is the authoritative full-stack evidence. Hosted SMTP deliverability, real CAPTCHA provider settings and hosted Supabase operations remain separate activation checks even after the local suite passes.
