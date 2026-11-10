# Implementation and verification record

Latest verification: 10 November 2026 (India time). The original v2 verification was 7 November. VoltNest v2 is a coding-only prelaunch release. No paid services, real charging payments, advertising activation, hosted database migrations or production deployment were performed.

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

All results below were rerun against the recovered and integrated v2 source, after fixing the issues found during verification.

| Check                                                     | Result                                                                                                       |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| TypeScript                                                | Passed                                                                                                       |
| ESLint                                                    | Passed                                                                                                       |
| Vitest unit/security/SSR tests                            | 94 passed in 10 files                                                                                        |
| Disposable PostgreSQL migration/RLS/RPC/upgrade tests     | 165 assertions passed, including 39 original-engine checks and 54 notification checks                        |
| Desktop/mobile demo and public-content Playwright suite   | 18 passed                                                                                                    |
| Desktop/mobile credential-free prelaunch Playwright suite | 6 passed                                                                                                     |
| Production build                                          | Passed with APP_MODE=preview                                                                                 |
| Production-built browser smoke                            | Passed at 1440px and 390px: hydration, nonce CSP, navigation, readiness, closed mutations and no ad requests |
| OpenStreetMap/Leaflet production smoke                    | Actual tiles downloaded and rendered through the environment's supported proxy                               |
| Runtime dependency audit                                  | 0 reported vulnerabilities at verification time                                                              |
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
