# Audit remediation — 15 November 2026 (India)

This release addresses the twelve findings in [the original audit](AUDIT-2026-11-14.md). The audit remains a historical record of the earlier source tree. These fixes preserve zero commission, simulated payments, independent host responsibilities, and the closed real-reservation boundary.

## Changes

| Finding                             | Remediation                                                                                                                                                                                                                                      |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| A01: unbounded uploads              | Atomic account/global count, bytes, hourly and concurrent admission before body reading or image decoding; bounded work; legacy accounting; protected lazy Storage cleanup. See [UPLOADS.md](UPLOADS.md).                                        |
| A02: unlimited demo workspaces      | Transactional local allocation registry, count/byte/rate caps, bounded SQLite files/journals, expiring signed workspaces and live-process leases. Existing unmanaged files are retained and counted. See [DEMO-RESOURCES.md](DEMO-RESOURCES.md). |
| A03: stale moderation               | Reviews require both the displayed revision and server-controlled submission version. Every submission advances the latter, including resubmissions without edits. Comparisons happen under the application lock; stale reviews return 409.      |
| A04: midnight schedules             | Additive database constraints now accept minute-based 00:00–00:30 and 23:30–24:00 slots consistently with form and validator bounds.                                                                                                             |
| A05: ₹600 search ceiling            | Default “Any price” includes the full supported range up to ₹10,000; URLs, reset controls and the slider share the contract.                                                                                                                     |
| A06: advertising document isolation | A reusable link component loads a fresh document for accounts, administration, auth, host/booking flows and the waitlist, including indirect navigation from public content. Ads stay disabled.                                                  |
| A07: disabled listing checkout      | Losing eligibility cancels unpaid holds and pending host requests and refunds pending deposits once. Deposit and manual acceptance also recheck eligibility.                                                                                     |
| A08: overdue balance                | New simulated payments are rejected at/after the reserved interval's end. Replays of recorded payments remain idempotent.                                                                                                                        |
| A09: disputes reclaiming slots      | Completed-session disputes retain completion and earnings history without blocking time again; active disputes remain blocking. Existing SQLite triggers upgrade transactionally.                                                                |
| A10: malformed schedules            | SQL validates nested properties/types with null-safe comparisons before casting; malformed schedules, photos and other required fields cannot enter submission.                                                                                  |
| A11: grace-period wording           | UI confirmations and backend errors use the booking's snapshotted grace value.                                                                                                                                                                   |
| A12: dependency advisory            | Updated the TypeScript ESLint chain and narrowly override its minimatch dependency to patched 11.0.8. Production and development dependency audits now report zero known vulnerabilities.                                                        |

The minimatch override is limited to `@typescript-eslint/typescript-estree`. Upstream 8.72.2 still requests vulnerable 10.x, so a normal compatible update alone did not resolve the advisory. The patched package retains the named CommonJS matching API used by that caller and supports this project's Node version. Remove the override when upstream adopts a patched range; recheck lint and the lockfile.

Additional improvements remove the redundant hundred-listing snapshot before discovery, batch photo signing under ordinary user permissions, and require current database capabilities in readiness with a three-second dependency deadline. Domain helpers also reject invalid calendar dates and nonfinite pricing inputs.

## Verification

Local TypeScript, lint and the preview production build passed. The final unit suite passed 202 cases in 19 files. The database harness passed 463 assertions, including two independent PostgreSQL connections competing for one upload reservation. Browser verification is recorded below; the pull request checks provide the exact remote-commit CI result.

- Final local unit run: 202 passed.
- Desktop/mobile simulator browser suite: 24 passed.
- Desktop/mobile preview browser suite: 16 passed, including document isolation on desktop and mobile.
- Full Supabase integration: five journeys run in the review branch CI. Inspect its checks for the final remote-commit result; this workspace does not have enough disk for the full service image set.

The new full Supabase journey exercises a real Storage admission rejection, both edited and unchanged stale resubmissions, publication of both midnight boundary schedules, and discovery of an approved ₹800 listing. The existing Auth/MFA/notification/publication journeys are retained. Browser ad-boundary testing uses a document-scoped provider stub, without activating an ad network or external account.

## Release and operational boundaries

Apply all ten migrations through `202611140003_readiness.sql` before deploying this code in Supabase mode. Existing hosted migrations are not rewritten. An old schema fails readiness rather than returning a misleading success. Preview remains credential-free. Review clients must refresh to send the new version fields; do not roll back to the old review contract without a compatibility plan.

No hosted migrations, public deployment, paid service, real-money payment, payout, advertising activation, or external marketing message is part of this fix. Keep the public service in preview until the configured hosted Auth/SMTP/CAPTCHA, private Storage, operator contact/retention, backup/restore and support checks are complete. Render account reconnection is still needed for exact deployment/log verification; public health checks alone cannot identify the deployed commit.

Resource limits fail closed. Photo orphan cleanup and expired demo cleanup are lazy and may leave capacity occupied until another relevant request. They protect application admission but do not replace hosting-layer traffic controls. Existing public legacy photos and previously issued signed URLs retain their documented visibility/expiry boundaries. Account deletion and broader retention remain operator workflows.
