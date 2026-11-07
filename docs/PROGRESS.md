# Implementation and verification record

Recovery record: 7 November 2026 (India time). This is a coding-only v2 upgrade. No production deployment, paid service purchase, advertising activation or live charging launch is performed by this release.

## Published MVP baseline

The original MVP source was published to GitHub main at e7965a2d520560242a5b18ef303f44f74ce8e28b and deployed to Render Free on 19 October 2026. It includes fictional four-city discovery, Leaflet maps, the complete SQLite-backed simulated booking/payment journey, host tools, restricted administration and Supabase migration foundations. The public site was verified at that release; this recovery record does not claim a new live-site check.

## v2 implementation being recovered

- Explicit preview/demo/Supabase runtimes with no silent production fallback to fictional data.
- Zero commission for new simulator policies; historical financial snapshots remain unchanged. Future charging fees will be paid directly to hosts.
- Production prelaunch screens and dashboards; real reservation, payment and charging mutations stay closed.
- Account confirmation/recovery/reset, profile preferences, saved chargers, export, waitlist withdrawal and deletion-request queue.
- Partial private host drafts, multi-photo sanitation, weekly schedules, approximate map selection, review reasons and revisions.
- Operator-provisioned, MFA-protected administration; additive RLS/RPC upgrades and protected anonymous lead submission.
- Shareable paginated discovery, original guides, public policies, mode-aware metadata and optional AdSense/consent adapters disabled by default.
- CI, readiness checks and configuration/deployment documentation.

## Historical checks before the environment reset

These results were executed against the earlier v2 working tree. They must not be treated as verification of recovered bytes until rerun:

| Check | Earlier result |
| --- | --- |
| TypeScript and lint | Passed during integration |
| Unit/SSR tests | 69 passed |
| Production build | Passed with APP_MODE=preview |
| Disposable PostgreSQL migration/RLS tests | 104 assertions passed in the database agent's final run, including 39 legacy assertions and upgrade-preservation cases |
| Desktop/mobile Playwright | Incomplete: discovery/content cases passed, but integration exposed a local same-origin regression rejecting demo login; a fix and regression tests were prepared and need verification |

The environment restart removed the unpublished working tree. Source is being reconstructed from recorded write operations and checkpointed on a separate branch. **Current recovery validation is pending.** The final release must update this record with fresh checks and their actual results.

## Required verification after recovery

Run TypeScript, lint, unit/SSR tests, preview production build, both sequential desktop/mobile browser suites and the disposable PostgreSQL harness. Verify the local-origin fix without weakening production CSRF checks. Verify branch/tree publication and leave main and the existing Render Blueprint untouched.

## External activation gates

No hosted Supabase account is configured. Hosted email/Auth refresh/recovery, actual Storage HTTP policy behavior, SMTP and CAPTCHA need credential-backed QA later. Local PostgreSQL uses a Supabase-shaped test harness; it does not prove hosted services work. AdSense approval, live CMP configuration, ad serving and revenue are unverified and disabled.

Real reservations, live payment collection, payouts, physical charger verification, private residential-address exchange, hardware control and incident-response operations are not activated. Deletion requests require an operator to execute cleanup and record the outcome. Real contact/retention/support policies must be supplied before actual customer acquisition.
