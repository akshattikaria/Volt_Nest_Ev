# v2 setup and future launch gates

> Portfolio context. The primary demo runs in `APP_MODE=demo`. This guide retains the optional Supabase account/application configuration and the original operating requirements. Its launch terminology describes that separate backend. Start with the [portfolio README](../README.md) for the current workflow.

This is a coding release. No external service account, real-world operating policy or production launch is required now.

## Credentials-free preview

Copy `.env.example` to `.env.local` and explicitly select `APP_MODE=preview` for this read-only configuration. `npm run dev` opens the real prelaunch design and original guides. Closed forms are intentional: the preview never pretends that a real signup was saved. For interactive financial journeys use `APP_MODE=demo`; every transaction remains fictional.

## Supabase prelaunch, when ready

1. Create a Supabase project, apply all migrations in order, and keep `marketplace_settings.prelaunch=true`. Never import demo fixtures. `supabase/config.toml` is also supplied for a disposable local stack.
2. Configure `APP_MODE=supabase`, exact HTTPS `APP_ORIGIN`, real `PUBLIC_CONTACT_EMAIL`, project URL and public anon key. Server-only `SUPABASE_SERVICE_ROLE_KEY` is used only for sanitized upload writes and protected anonymous waitlist submission. Never put it in a NEXT_PUBLIC variable.
3. Set a long random `RATE_LIMIT_SECRET`. The hosting proxy must overwrite its trusted forwarded-IP header; the app hashes the last forwarded address and stores no raw IP. Verify that behavior on your deployment. CAPTCHA plus the global/database limits remain necessary; a proxy configuration is not anti-abuse on its own.
4. Configure Turnstile and the same provider in Supabase Auth. Set the site/secret keys and `AUTH_CAPTCHA_ENABLED=true`. Supabase verifies authentication CAPTCHA tokens once; lead submissions use server verification instead. Never verify the same single-use token twice. `ALLOW_LOCAL_AUTH_WITHOUT_CAPTCHA` is honored only outside production.
5. Configure Supabase email confirmation, site URL and exact callback URL. For real users configure an SMTP provider in Supabase; the built-in mail sender is limited to testing. Confirm signup, resend, recovery, reset, logout and session refresh with two real test accounts.
6. Privately grant one verified user administrator status by UUID. Never derive privileges from signup metadata. Enroll/verify TOTP at `/account/security`; administrative RLS/RPC operations require AAL2.
7. Test draft/private photo ownership, actual Storage API behavior, application revisions/review, published sanitized images, saved chargers, account export and privacy-request processing. Plain PostgreSQL assertions do not replace hosted Auth/Storage QA.
8. Review privacy/contact/retention language before collecting real leads. The default product explains manual processing; there is no automated marketing sender, deletion worker or regulator/legal certification. Account deletion requests require operator execution, including object cleanup, with an audit outcome. Record the real retention policy before public acquisition.

## Operations with limited time

- Weekly: review applications and privacy requests, check provider quotas/errors, apply reviewed dependency updates, and run tests before source publication.
- Before sharing after inactivity: wake/recheck free services and test email/login. Free hosting is not an uptime guarantee.
- Backups: create an encrypted project export in operator-controlled storage, include Storage objects as appropriate, and rehearse restoration into a disposable project. Do not commit exports.
- Cleanup: inspect unreferenced draft objects and anonymous rate-limit records; use a reviewed retention procedure. Do not remove pending application evidence or historical ledger data blindly.
- Emergency: disable public signup/ads and keep reservations closed; review logged error codes without recording passwords, tokens, email payloads or precise home addresses.

## Deferred intentionally

Live reservations, external payment attestations, host contact/address exchange, incident response, support SLAs, metered charging, hardware control and legal operating policies are not activated in this release. Drivers will pay hosts directly when a separately reviewed reservation launch is implemented. Changing the revenue model does not make fictional payment verification suitable for real money.

Configuration note: set NEXT_PUBLIC values before building and rebuild after changing them. A runtime-only environment change does not update browser bundles. Saved chargers are limited to 100 per account; host applications are limited to ten per account.

Local service testing uses the pinned Supabase CLI 3.0.0 runner, which matches the supplied [local_smtp] configuration. Run npm run test:integration in a Docker-capable coding environment; do not point the disposable suite at a hosted project. Notification delivery is in-app only until a separate mail adapter is configured and tested.
