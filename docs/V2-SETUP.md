# Optional Supabase backend setup

The public demo needs none of this. This guide configures `APP_MODE=supabase`, the separate runtime that demonstrates real authentication, database authorization, private storage and administrator MFA. To see it working without a hosted project, run the [local integration suite](LOCAL-INTEGRATION.md).

## Credentials-free preview

Copy `.env.example` to `.env.local` and explicitly select `APP_MODE=preview` for this read-only configuration. `npm run dev` opens the read-only design and guides. Closed forms are intentional: the preview never pretends that a submission was saved. For interactive financial journeys use `APP_MODE=demo`; every transaction remains fictional.

## Configure a hosted project

1. Create a Supabase project, apply all migrations in order, and keep `marketplace_settings.prelaunch=true`. Never import demo fixtures. `supabase/config.toml` is also supplied for a disposable local stack.
2. Configure `APP_MODE=supabase`, exact HTTPS `APP_ORIGIN`, real `PUBLIC_CONTACT_EMAIL`, project URL and public anon key. Server-only `SUPABASE_SERVICE_ROLE_KEY` is used only for sanitized upload writes and protected anonymous interest-form submission. Never put it in a NEXT_PUBLIC variable.
3. Set a long random `RATE_LIMIT_SECRET`. The hosting proxy must overwrite its trusted forwarded-IP header; the app hashes the last forwarded address and stores no raw IP. Verify that behavior on your deployment. CAPTCHA plus the global/database limits remain necessary; a proxy configuration is not anti-abuse on its own.
4. Configure Turnstile and the same provider in Supabase Auth. Set the site/secret keys and `AUTH_CAPTCHA_ENABLED=true`. Supabase verifies authentication CAPTCHA tokens once; lead submissions use server verification instead. Never verify the same single-use token twice. `ALLOW_LOCAL_AUTH_WITHOUT_CAPTCHA` is honored only outside production.
5. Configure Supabase email confirmation, site URL and exact callback URL. To deliver mail outside testing, configure an SMTP provider in Supabase; the built-in mail sender is limited to testing. Confirm signup, resend, recovery, reset, logout and session refresh with two real test accounts.
6. Privately grant one verified user administrator status by UUID. Never derive privileges from signup metadata. Enroll/verify TOTP at `/account/security`; administrative RLS/RPC operations require AAL2.
7. Test draft/private photo ownership, actual Storage API behavior, application revisions/review, published sanitized images, saved chargers, account export and privacy-request processing. Plain PostgreSQL assertions do not replace hosted Auth/Storage QA.
8. Review the privacy, contact and retention wording before accepting anyone's real details. There is no automated mail sender or deletion worker. Account deletion requests require operator execution, including object cleanup, with an audit outcome. Record the retention policy first.

## Operating a hosted copy

- Check provider quotas and errors, and apply reviewed dependency updates.
- Keep encrypted backups outside Git, include Storage objects, and rehearse a restore into a disposable project.
- Do not remove application evidence or ledger history when cleaning up draft objects and rate-limit records.
- Keep passwords, tokens, email payloads and home addresses out of logs.

## Out of scope

Live reservations, real payments, metered charging, hardware control and customer support are not part of this project.

Configuration note: set NEXT_PUBLIC values before building and rebuild after changing them. A runtime-only environment change does not update browser bundles. Saved chargers are limited to 100 per account; host applications are limited to ten per account.

Local service testing uses the pinned Supabase CLI 3.0.0 runner, which matches the supplied [local_smtp] configuration. Run npm run test:integration in a Docker-capable coding environment; do not point the disposable suite at a hosted project. Notification delivery is in-app only until a separate mail adapter is configured and tested.
