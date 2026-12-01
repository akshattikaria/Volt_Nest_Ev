# Booking and payment contract

> Portfolio context. The current public demonstration uses `APP_MODE=demo`, synthetic chargers, and simulated money. The booking state machine below is its engineering contract. References to production prelaunch describe the separate Supabase runtime, where charging reservation and payment mutations are closed.

## Product model and release boundary

VoltNest v2 is a **production prelaunch** product. Real reservations, charging payments and charging-session mutations remain disabled at both HTTP and database boundaries. Future drivers will pay hosts directly, and VoltNest will take no booking commission. This release collects no real charging payment or deposit and does not verify that an external payment occurred.

The existing booking engine is preserved as an explicitly selected fictional development simulator and as historical schema compatibility. The deposit/balance workflow below describes that simulator, not the current prelaunch user journey or a commitment to collect deposits at launch.

## Simulator pricing and historical records

The backend is the financial and booking authority. A reservation refers to a fixed time interval, not a promise of delivered kWh. Price, deposit, commission and cancellation/grace rules are snapshotted when the backend creates a hold. Deposit plus balance always equals total. Paise are integers, with one rounding step per percentage.

New simulator policies default to **0% commission**. For a fictional ₹200 booking with a 30% simulated deposit, the deposit is ₹60 and the remaining balance ₹140; the simulated host earning is ₹200 and platform commission ₹0. The deposit is part of the total, not an additional fee. Alternate deposit percentages remain supported for regression testing.

Earlier MVP examples used 12% commission: ₹176 host earnings and ₹24 platform commission on ₹200. Those are **historical assumptions only**. Existing booking snapshots, receipts, ledger entries and earnings must retain their original values. The v2 migration changes prospective defaults and does not rewrite financial history.

## Preserved simulator state machine

| Trigger and actor                                | Required state                                                                                     | Result                                                                                                 |
| ------------------------------------------------ | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| Driver reserves valid scheduled slot             | Approved and available listing; future non-overlapping time                                        | `held`, payment `unpaid`, session `not_started`                                                        |
| Backend expiry reconciliation                    | Unpaid hold past expiry                                                                            | `expired`; interval released                                                                           |
| Verified successful simulated deposit            | `held`, unexpired, unpaid, listing still approved/available                                        | `confirmed` or `pending_approval`; payment `deposit_paid`                                              |
| Host accepts request                             | `pending_approval`, deposit paid, listing owner, charger approved/available and interval not ended | `confirmed`                                                                                            |
| Host rejects request                             | `pending_approval`, owner                                                                          | `rejected`, full simulated refund; interval released                                                   |
| Verified successful balance                      | `confirmed`, deposit paid, charger approved/available, before the reserved interval ends           | payment `paid`                                                                                         |
| Host verifies driver code                        | `confirmed`, paid, correct code and owner                                                          | session `checked_in`                                                                                   |
| Host starts session                              | Confirmed, checked in                                                                              | session `charging`                                                                                     |
| Host completes session                           | Confirmed, charging                                                                                | Booking/session `completed`; snapshotted earnings recorded once; zero-value commission entries omitted |
| Driver cancels before check-in                   | Held/pending/confirmed, booking owner                                                              | `cancelled`; simulated refund according to snapshotted terms; interval released                        |
| Host reports failure before check-in             | Held/pending/confirmed, listing owner                                                              | `cancelled`; full simulated refund; interval released                                                  |
| Host marks no-show                               | Confirmed, not started, start + grace elapsed                                                      | `no_show`; late-cancellation simulated refund rule                                                     |
| Driver flags problem                             | Confirmed/completed, booking owner                                                                 | `disputed`; manual review required                                                                     |
| Listing is paused, disabled or edited for review | Unpaid hold or paid manual request                                                                 | `cancelled`; any pending payment fully refunded; interval released                                     |

Payments have separate attempt states (`succeeded`, `failed`, `cancelled`). A failed or cancelled simulator attempt keeps the reservation unchanged. A reused idempotency key returns the original event and cannot be used for a different booking or stage. Repeated completion or refund is rejected by terminal-state validation and/or database uniqueness. Full simulated refunds set payment state `refunded`; partial refunds are represented explicitly in refund records and signed receipt-ledger entries while the original paid-stage status remains an audit record.

Listing changes and cancellation/refund records are committed together. Existing confirmed reservations remain visible after a pause or disablement so the driver can cancel; cancellation while the charger is unavailable or no longer approved receives the full paid amount, even inside the late-cancellation window. An unpaid checkout receives no invented refund. Replayed successful payment callbacks return their original event and the current reservation state without charging or refunding again.

New balance payments must arrive strictly before the reserved interval's end. Payment during the interval is permitted for a late arrival, subject to the usual full-payment check-in rule; payment after that interval is rejected. Replaying an already-recorded payment after the deadline remains idempotent. A host cannot accept an elapsed manual request, but can still reject it with a full refund.

Session transitions do not update from a browser flag alone. Only the owning host can check in, start and finish; only the booking's driver can simulate payment or cancel it. The driver receives the booking code and supplies it to the host. The upgraded production prelaunch does not expose a usable reservation or payment entry point merely because these historical simulator records exist.

## Time, concurrency and gateway boundaries

The legacy SQL simulator requires the actual reserved interval for check-in, allowing configured early grace. Local demo arrival may bypass the clock only through an explicitly named simulation control. No-show cannot bypass the snapshotted grace period, which is also shown in prompts and errors. Disputes have no automated resolution or settlement flow and continue to block an active reserved interval until an operator handles them. A dispute about a completed session preserves `sessionStatus=completed` and never reacquires its former slot; completed sessions and their original earnings stay in historical reporting. Existing local SQLite files upgrade their overlap triggers transactionally, without rewriting financial history.

Expiry is lazy and transactional: relevant simulator reads/mutations reconcile unpaid holds. No paid scheduled job or daily operator action is required for simulator booking correctness. Manual host requests do not auto-expire; a real reservation release needs a response deadline and operating procedures appropriate to direct-to-host payments.

SQLite uses a write transaction and overlap triggers; independent-process tests exercise races. PostgreSQL locks relevant rows and uses an exclusion constraint over `[start,end)` intervals. Adjacent slots are allowed; overlapping active reservations are rejected. Direct application writes to financial tables are revoked in Supabase.

The local gateway creates an HMAC-authenticated simulated event and verifies its signature, booking, amount and request key before confirming simulated payment. The SQL simulator is separately constrained to simulated records for engineering tests. Neither creates real funds, merchant settlements or payouts.

A future direct-to-host reservation release must define host payment instructions, optional host attestations, cancellations, no-shows, access and incident support. It must not label an external payment as gateway-verified or reuse fictional deposit/refund records as proof that real money moved. Advertising revenue is separate from charging transactions and has no role in booking state transitions.
