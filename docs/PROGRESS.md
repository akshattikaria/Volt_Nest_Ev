# Portfolio release and verification

Updated 30 December 2026. The current objective is a reproducible engineering portfolio with an interactive synthetic demo, clear documentation, and verified account/application workflows.

## Implemented foundation

- A driver/host simulator covers discovery, filters, slot holds, simulated payment retries, cancellation/refunds, check-in, charging sessions, and receipts.
- Signed browser workspaces have bounded allocation, storage, and lifetimes.
- The Supabase backend implements email-confirmed accounts, recovery, preferences, private sanitized photos, partial host drafts, IST schedules, and versioned reviews.
- Database policies and RPCs enforce ownership, administrator MFA, independent publication controls, private notifications, and privacy workflows.
- SQL migrations and tests preserve historical booking/ledger values and exercise concurrent admission.
- The portfolio release adds visible project framing, a driver-to-host walkthrough, screenshots, an architecture overview, and an interactive demo deployment configuration.

## Checks on 30 December 2026

Run on macOS with Node 24.19.0, against the source in the pull request that updated this file.

| Check                                | Result                                                                                                   |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------- |
| TypeScript, ESLint, demo build       | Passed                                                                                                   |
| Vitest                               | 213 passed in 21 files                                                                                   |
| PostgreSQL suite                     | 463 assertions passed on a disposable local PostgreSQL 17, using the same SQL files as `npm run test:db` |
| Simulator browser suite              | 26 passed (desktop and mobile)                                                                           |
| Read-only preview browser suite      | 16 passed (desktop and mobile)                                                                           |
| Full journey on the production build | Passed on desktop and mobile, with no page errors, failed requests or sideways scrolling                 |
| Full journey on the live site        | Passed on desktop and mobile, on commit `319e209`, before this release                                   |
| `npm audit`                          | 0 known vulnerabilities after updating dependencies                                                      |
| Supabase integration suite           | Not run on this machine because it needs Docker. GitHub Actions runs it on every pull request            |

The full journey is: reserve as a driver, pay the deposit and balance, switch to host, check in with the code, start and complete the session, and open the receipt.

### What changed

- Next.js moved from 16.4.2 to 16.5.3, and other packages were updated within their existing ranges. The audit had listed advisories in Next.js, Vite, cross-spawn, semver and minimatch. The old minimatch override was removed because the patched version is now selected normally.
- The empty "Host session controls" panel no longer appears on finished bookings, and the activity trail uses plain wording in place of internal state names.
- The `/waitlist` page is presented as a form-handling demo with fictional sample details. The validation, consent and rate-limit code behind it is unchanged.
- Documentation no longer describes the project as a product preparing to launch.

## Deployment

The live site runs application commit `6418c75a9de499b4aca6d8305e786bb152d69681`, deployed on 30 December 2026 and confirmed in Render. Later commits that change only documentation do not need a deploy. All three GitHub Actions jobs, including six Supabase journeys, passed on the merged source.

Checked on the live site after that deploy:

- The full journey passed twice on desktop and twice on mobile, with no page errors, failed requests or sideways scrolling.
- The public-demo verifier passed, including the administrator restrictions.
- Clicking **Continue as driver** the moment it appears worked in 6 of 6 tries.

The last check covers a bug found on the previous deploy, `af3f513`. The button was visible before it could respond, so a very early click was lost. The login buttons now stay disabled until they can respond, and a browser test with slowed scripts covers it.

## Earlier results: 1 December 2026

| Check                                     | Current source result                                                                                                                                              |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Production demo build, TypeScript, ESLint | Passed on the final source, including the recovery-proxy edit.                                                                                                     |
| Vitest                                    | 211 passed in 21 files, including callback and proxy regressions.                                                                                                  |
| Disposable PostgreSQL                     | 463 assertions passed.                                                                                                                                             |
| Read-only desktop/mobile browser suite    | 16 passed.                                                                                                                                                         |
| Simulator desktop/mobile browser suite    | 24 passed in a single final run in 3.4 minutes, after updating an obsolete public-content heading selector.                                                        |
| Production desktop/mobile walkthrough     | Passed through the actual homepage CTA, role switch, session completion, and receipt. Public administrator routes rejected access, with zero uncaught page errors. |
| Full local Supabase suite                 | 6 passed in 2.0 minutes, including revoked-session recovery and all five account/application journeys. Every case executed, with zero skips.                       |
| Screenshots                               | Captured from the production demo and visually reviewed.                                                                                                           |

### Recovery change

The proxy previously called `auth.getUser()` before the callback exchanged its PKCE code. A revoked older session can make Supabase clear the pending verifier, breaking the recovery exchange. The callback now performs the exchange before normal proxy session validation. Targeted tests cover that ordering and bounded failure diagnostics.

The original account/recovery journey and the new revoked-session regression both passed against actual local Supabase Auth. The regression revokes a browser session while a recovery email is in flight. The complete six-journey suite passed through Auth, PostgreSQL, Storage, Mailpit, and administrator MFA. This demonstrated failure mechanism does not establish the root cause of the historical CI failure.

The cloud integration run used the standard `npm run test:integration` command with documented writable caches, installed Chromium, and `VOLTNEST_LOCAL_HEALTH_CHECKS=1`. The opt-in flag corrected proxy-routed container loopback probes. Outbound traffic used the configured proxy and TLS verification. [Cloud execution](LOCAL-INTEGRATION.md#managed-cloud-execution)

## Before the portfolio release

Environment setup against main commit `0d196c951a5bb632692861b6551505b1ab160496` passed the production preview build, TypeScript, ESLint, 202 unit tests, the disposable PostgreSQL suite, 24 simulator browser cases, and 16 preview browser cases. The SQL suite's recorded total for that source is 463 assertions. The local Supabase attempt stopped during service startup when proxy-routed Auth/Storage health checks returned HTTP 403.

The earlier PR #3 service integration run passed five journeys. The subsequent merge run failed password recovery twice and skipped four dependent journeys. Those historical results describe different runs and must be considered separately. [Passing PR run](https://github.com/akshattikaria/Volt_Nest_Ev/actions/runs/43727055599) · [Failing merge run](https://github.com/akshattikaria/Volt_Nest_Ev/actions/runs/43854953896)

## Historical engineering evidence

The November audit and remediation report retain the original findings, fixes, and test records. They explain upload budgets, bounded demo resources, exact review versions, schedule boundaries, navigation recovery, and idempotent booking behavior. [Audit](AUDIT-2026-11-14.md) · [Remediation](AUDIT-FIXES.md)
