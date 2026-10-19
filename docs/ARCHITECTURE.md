# Architecture and implementation plan

Next.js App Router renders a responsive marketplace. Client components provide maps and forms; all authoritative mutations run through same-origin route handlers. Zod validates input. Integer paise prevents floating-point accounting errors. Dates are UTC instants; schedules and calendar inputs use Asia/Kolkata.

1. Foundation: design tokens, reusable shadcn-style Button, navigation and public pages.
2. Discovery: fictional chargers across four cities, technical filters, approximate map pins, listing details.
3. Booking: atomic holds, expiry, fixed-slot pricing, simulated trusted callbacks, balance and session lifecycle.
4. Marketplace: driver/host/admin workspaces, listing moderation, Supabase Auth and Storage, waitlist.
5. Quality: unit and integration tests, Playwright journeys, PostgreSQL migrations and RLS review, build and docs.

Local demo uses server-side SQLite (not browser persistence), isolated per signed demo workspace cookie. It is single-instance development infrastructure, not production storage. Supabase mode uses authenticated Postgres RPCs and RLS. No live money or payouts. Public launch stays prelaunch until separately reviewed; demo data never enters real tables.

Booking states: held → pending_approval or confirmed → completed. Terminal alternatives: expired, cancelled, rejected, no_show, disputed. Payment state is separate: unpaid, deposit_paid, paid, refunded. Session: not_started → checked_in → charging → completed. Only backend-confirmed simulated payments change payment state. A paid deposit is included in the total. Commission is earned only on completion.

The implemented state machine, cancellation rules and backend authority boundaries are detailed in [BOOKING.md](BOOKING.md). Executed checks and limitations are in [PROGRESS.md](PROGRESS.md). Single daily schedules, one connector and one cover image are deliberate simplifications. Branding is centralized in `src/lib/domain.ts` plus the small wordmark in the shell.
