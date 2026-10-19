# Booking and payment contract

The frontend is never the financial or booking authority. A reservation refers to a fixed time interval, not a promise of delivered kWh. Price, deposit, commission and cancellation/grace rules are snapshotted when the backend creates the hold. Deposit plus balance always equals total. Paise are integers, with one rounding step per percentage.

| Trigger and actor                     | Required state                                              | Result                                                                       |
| ------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------- |
| Driver reserves valid scheduled slot  | Approved and available listing; future non-overlapping time | `held`, payment `unpaid`, session `not_started`                              |
| Backend expiry reconciliation         | Unpaid hold past expiry                                     | `expired`; interval released                                                 |
| Verified successful simulated deposit | `held`, unexpired, unpaid                                   | `confirmed` or `pending_approval`; payment `deposit_paid`                    |
| Host accepts request                  | `pending_approval`, deposit paid, listing owner             | `confirmed`                                                                  |
| Host rejects request                  | `pending_approval`, owner                                   | `rejected`, full simulated refund; interval released                         |
| Verified successful balance           | `confirmed`, deposit paid                                   | payment `paid`                                                               |
| Host verifies driver code             | `confirmed`, paid, correct code and owner                   | session `checked_in`                                                         |
| Host starts session                   | confirmed, checked in                                       | session `charging`                                                           |
| Host completes session                | confirmed, charging                                         | booking/session `completed`; earnings and commission estimates recorded once |
| Driver cancels before check-in        | held/pending/confirmed, booking owner                       | `cancelled`; refund according to snapshotted terms; interval released        |
| Host reports failure before check-in  | held/pending/confirmed, listing owner                       | `cancelled`; full simulated refund; interval released                        |
| Host marks no-show                    | confirmed, not started, start + grace elapsed               | `no_show`; late-cancellation refund rule                                     |
| Driver flags problem                  | confirmed/completed, booking owner                          | `disputed`; manual review required                                           |

Payments have separate attempt states (`succeeded`, `failed`, `cancelled`). A failed or cancelled gateway attempt keeps the reservation unchanged. A reused idempotency key returns the original event and cannot be used for a different booking or stage. Repeating completion or refund is rejected by terminal-state validation and/or database uniqueness. Full refunds set payment state `refunded`; partial refunds are represented explicitly in refund records and signed receipt-ledger entries while the original paid-stage status remains an audit record.

Session transitions do not update from the browser alone. Only the owning host can check in, start and finish; only the booking's driver can pay or cancel it. Database RLS and server authorization independently restrict records. Public availability returns time ranges without identities or check-in codes.

Supabase check-in requires the actual reserved interval, allowing the configured early grace. Local demo arrival may bypass the clock only through an explicitly named simulation control. No-show cannot bypass the grace period. Disputes have no automatic resolution flow and continue to block an active reserved interval until an operator handles them; completed sessions stay in historical reporting.

Automatic expiry is lazy and transactional: each relevant backend read/mutation reconciles unpaid holds. No scheduled paid job or daily operator action is required for booking correctness. Manual host requests do not yet auto-expire; add a response deadline and automatic full refund before real operations.

SQLite runs a write transaction and overlap triggers; independent-process tests exercise races. PostgreSQL locks relevant rows and uses an exclusion constraint over `[start,end)` intervals. Adjacent slots are allowed; overlapping active reservations are rejected. Direct application writes to financial tables are revoked in Supabase.

The local gateway creates an HMAC-authenticated event and verifies signature, booking, amount and request key before confirming payment. The SQL simulator is separately constrained to simulated records for engineering tests. Neither creates real funds or payouts. A future real marketplace adapter must validate provider webhooks and the approved collection/settlement model before real bookings are enabled.
