# Implementation and verification record

Latest verification: 15 November 2026 (India time). Audit remediation is documented in [AUDIT-FIXES.md](AUDIT-FIXES.md); the verification tables below retain the preceding publication-release evidence. The original v2 verification was 7 November. VoltNest v2 is a coding-only prelaunch release. No paid services, real charging payments, advertising activation, hosted database migrations or production deployment were performed.

## Audit remediation

All twelve audit findings have implementation changes and targeted regressions. Three additive migrations protect exact review submissions, align schedule validation, reserve upload capacity, and expose schema readiness. The public preview remains unchanged by this fix release. See [audit remediation and final checks](AUDIT-FIXES.md).

## Implemented

- Explicit credential-free preview, fictional development demo and Supabase runtimes; missing production configuration never silently switches to demo.
- Zero commission for new simulator policies and database settings, preserving historical booking/ledger/earnings values. Future charging fees are paid directly to hosts.
- Account confirmation/resend/recovery/reset, profile preferences, saved chargers, account export, verified waitlist withdrawal and operator-reviewed deletion requests.
- Partial host drafts, private sanitized photo galleries, weekly IST schedules, approximate map picker, submission/revision history and review reasons.
- Administrator AAL2/MFA authorization throughout RLS/RPC access, functional application/privacy review queues, audit events and paginated discovery/admin interfaces.
- Protected server-only anonymous lead submissions with CAPTCHA, bounded bodies, salted source identifiers, per-source limits and an atomic global 100/hour backstop.
- Real prelaunch booking/payment/session writes denied through HTTP and SQL. The existing development simulator remains interactive end to end.
- Shareable filters, saved chargers, four original guides, mode-aware metadata/sitemap, privacy/contact/terms and optional AdSense/CMP integration disabled by default.
- CI, readiness checks, safe environment examples and setup/deployment documentation.

## Fresh executed checks

Current source checks and explicitly identified earlier v2 smoke checks are recorded below. The sprint notes distinguish executed checks from external activation work.

| Check                                                     | Result                                                                                                       |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| TypeScript                                                | Passed                                                                                                       |
| ESLint                                                    | Passed                                                                                                       |
| Vitest unit/security/SSR tests                            | 109 passed in 12 files                                                                                       |
| Disposable PostgreSQL migration/RLS/RPC/upgrade tests     | 357 assertions passed: 229 previous checks, 116 publication checks and 12 upgrade checks                     |
| Desktop/mobile demo and public-content Playwright suite   | 24 cases passed across the existing suite and corrected recovery regressions                                 |
| Desktop/mobile credential-free prelaunch Playwright suite | 14 passed                                                                                                    |
| Production build                                          | Passed with APP_MODE=preview                                                                                 |
| Earlier v2 production-built browser smoke                 | Passed at 1440px and 390px: hydration, nonce CSP, navigation, readiness, closed mutations and no ad requests |
| Earlier v2 OpenStreetMap/Leaflet production smoke         | Actual tiles downloaded and rendered through the environment's supported proxy                               |
| Earlier v2 runtime dependency audit                       | 0 reported vulnerabilities at that verification time                                                         |
| Source secret/forbidden-file scan                         | No known credential patterns or forbidden database/env files found                                           |

Verification caught and corrected a local internal-host/origin mismatch, zero-commission test locator ambiguity, streamed robots metadata locator ambiguity, an administrator privacy-action contract mismatch and misleading image fallback behavior. New database cases cover actual administrator privacy resolution/audit/export and the global lead cap. Browser tests were rerun successfully after the fixes.

## Publication and deployment boundary

The source upgrade is published on `work/voltnest-v2-prelaunch`, separately from main. The original MVP baseline remains main commit e7965a2d520560242a5b18ef303f44f74ce8e28b. Its Render demo was deployed and verified on 19 October 2026. This coding release makes no new claim about that website's current uptime.

Do not merge/sync the new render.yaml until intentionally replacing the demo. Render Blueprint Auto Sync can apply configuration changes independently of service auto-deploy settings. See DEPLOYMENT.md.

## Deferred external verification and operational limits

No hosted Supabase, SMTP, CAPTCHA or AdSense account is configured. Hosted Auth email/refresh/recovery, actual Storage HTTP policies and provider configuration require credential-backed QA later. The disposable SQL harness is not a substitute for those services. AdSense approval, live CMP configuration, ad serving and revenue remain unverified and disabled.

Real reservations, payment collection/payouts, physical charger verification, private residential-address exchange, hardware control and incident-response operations remain outside this prelaunch release. Deletion requests require actual operator cleanup and an audit outcome; no automatic deletion worker is claimed. Real privacy contact, retention/support procedures and provider setup must be completed before customer acquisition. Free hosting can sleep, pause or hit quotas; no uptime guarantee is made.

## Notifications and full service integration sprint — 10 November

The private `/notifications` inbox and unread bell are implemented with transactional application/privacy events, immutable-event deduplication, recipient isolation, administrator MFA, stable pagination and idempotent read controls. Prepared notification email templates perform no delivery. Real notification email sending, advertisements and charging payments remain disabled.

The pinned Supabase CLI 3.0.0 harness starts an isolated project with actual Auth, PostgreSQL, Storage and Mailpit. Two new browser journeys passed against these services in [Quality run 42866207443](https://github.com/akshattikaria/Volt_Nest_Ev/actions/runs/42866207443): real captured-email confirmation/recovery, changed-password login, profile persistence in a new browser context, token refresh, sanitized private photo upload/access, host revision/publication, real administrator TOTP, and notification delivery/isolation/read behavior. The separate application job passed all 24 existing desktop/mobile journeys, unit checks and production build; the database job passed 165 assertions. No provider account or external email recipient was used.

The coding environment's 7.9GB filesystem could not unpack the full Supabase database/storage images. Its smaller diagnostic did not pass signup and is not counted as service verification. The successful full standard suite in GitHub CI is the authoritative integration result. Temporary diagnostic containers, network, gateway and images were cleaned up. See LOCAL-INTEGRATION.md for repeatable commands and resource requirements.

Hosted SMTP delivery, actual CAPTCHA provider configuration and hosted Supabase operations still require activation QA later. The local Auth bypass is development-only; production verification is not weakened. This remains a draft code release with main and Render untouched.

## Workflow recovery and independent administration — 11 November

Administrative applications, privacy requests and waitlist entries now have independent pages, totals, search and status filters. Applying or reviewing one queue retains the others' pages. Stable refresh reads the latest requested query even when a review completes late; failed searches can be retried, and authorization-denied refreshes clear previously loaded private rows. The new additive migration leaves existing dashboard clients compatible and requires current administrator status plus AAL2 for every queue read.

Discovery recovers stale shared/history page numbers; filter changes reset pagination. Backend action errors appear inside the active confirmation dialog with retry controls. A single skip link focuses the main content, and mobile navigation supports Escape, outside dismissal, route changes and desktop resizing. Account preferences cannot retain an invalid host-only vehicle value after switching to driver interest. Privacy history now shows the operator outcome separately from the user's original request.

Local checks passed 97 unit tests and all 229 SQL assertions. The first browser run found ambiguous new test selectors and a duplicate skip link; those were corrected. All 24 demo/recovery cases and 12 prelaunch cases also passed together in [CI run 42982327039](https://github.com/akshattikaria/Volt_Nest_Ev/actions/runs/42982327039), alongside the unit, database and production-build jobs. The expanded real Supabase suite adds independent queue navigation, applied-filter preservation, genuine administrator access revocation and delayed-review/network-failure recovery. That initial CI run passed its existing two service journeys but caught an exact-label locator ambiguity in the third; select locators now use the accessible combobox role and actions have a bounded timeout. The current full-service verification is linked from [draft PR #1](https://github.com/akshattikaria/Volt_Nest_Ev/pull/1). No local partial stack is counted as passing service verification. See RELIABILITY.md for behavior and boundaries.

## Listing publication controls — 14 November

Hosts can pause and resume listing publication independently of administrator suspension. MFA-authorized administrators record a private reason when suspending or reinstating a listing. Saving, resubmitting or approving an application retains those independent decisions. State changes require a current integer version and fixed-order row locks; repeated desired states do not duplicate audit history or notifications. Unavailable saved references can be cleaned up without removing visible bookmarks.

Public discovery, detail RPCs, direct row reads, saved-list details and new photo signing share the same visibility predicate. Owners and properly authenticated administrators retain private evidence access. Hidden and unknown charger links show the same recovery screen. Existing photo links and legacy public objects have the limits documented in PUBLICATION.md; a shared image can remain public through another visible listing.

Resumed verification found and fixed a legacy upgrade edge: deliberate reinstatement restores a disabled linked listing only when its application is still approved, preserves the host pause, and never promotes an unreviewed draft. Approval notification wording now distinguishes review approval from actual publication. The SQL harness passed all 357 assertions, unit checks passed all 109 tests, and the desktop/mobile prelaunch browser suite passed all 14 cases. The expanded fourth real Supabase journey covers pause/resume, moderation, reapproval, public RLS/Storage, bookmarks, stale versions and generic private notifications; current full-service results are linked from draft PR #1. No hosted provider configuration, paid services, live payments, advertising activation, main merge or Render deployment was performed.
