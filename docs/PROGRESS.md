# Portfolio release and verification

Updated 1 December 2026. The current objective is a reproducible engineering portfolio with an interactive synthetic demo, clear documentation, and verified account/application workflows.

## Implemented foundation

- A driver/host simulator covers discovery, filters, slot holds, simulated payment retries, cancellation/refunds, check-in, charging sessions, and receipts.
- Signed browser workspaces have bounded allocation, storage, and lifetimes.
- The Supabase backend implements email-confirmed accounts, recovery, preferences, private sanitized photos, partial host drafts, IST schedules, and versioned reviews.
- Database policies and RPCs enforce ownership, administrator MFA, independent publication controls, private notifications, and privacy workflows.
- SQL migrations and tests preserve historical booking/ledger values and exercise concurrent admission.
- The portfolio release adds visible project framing, a driver-to-host walkthrough, screenshots, an architecture overview, and an interactive demo deployment configuration.

## Verification before portfolio edits

Environment setup against main commit `0d196c951a5bb632692861b6551505b1ab160496` passed the production preview build, TypeScript, ESLint, 202 unit tests, the disposable PostgreSQL suite, 24 simulator browser cases, and 16 preview browser cases. The SQL suite's recorded total for that source is 463 assertions. The local Supabase attempt stopped during service startup when proxy-routed Auth/Storage health checks returned HTTP 403.

The earlier PR #3 service integration run passed five journeys. The subsequent merge run failed password recovery twice and skipped four dependent journeys. Those historical results describe different runs and must be considered separately. [Passing PR run](https://github.com/akshattikaria/Volt_Nest_Ev/actions/runs/43727055599) · [Failing merge run](https://github.com/akshattikaria/Volt_Nest_Ev/actions/runs/43854953896)

## Portfolio release checks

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

## Deployment evidence

The last recorded Render deployment was verified on 16 November 2026 in read-only preview mode at commit `0d9b836dc5ae30a380b90b449d546ecab0367c41`. The current release prepares demo mode, public driver/host access, and a generated session secret. Public deployment of the portfolio release is pending verification.

## Historical engineering evidence

The November audit and remediation report retain the original findings, fixes, and test records. They explain upload budgets, bounded demo resources, exact review versions, schedule boundaries, navigation recovery, and idempotent booking behavior. [Audit](AUDIT-2026-11-14.md) · [Remediation](AUDIT-FIXES.md)
