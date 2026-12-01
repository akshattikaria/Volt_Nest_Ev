# Access the portfolio demo

For local development, run the app with `APP_MODE=demo` and open http://localhost:3000 on the same machine. The Next.js scripts bind to `0.0.0.0` so a cloud workspace or reverse proxy can forward the service.

A cloud workspace's localhost address refers to that workspace. Use its supported HTTP preview or port-forwarding controls to open the app on another computer. A configured forwarding URL still needs a running app and a successful request.

## Public hosting

The existing Render address is https://voltnest-demo.onrender.com. The portfolio release configures an interactive demo for that service. Check [PROGRESS.md](PROGRESS.md) for the latest deployment evidence and [DEPLOYMENT.md](DEPLOYMENT.md) for release instructions.

Render supplies a public HTTPS origin and an assigned port. `scripts/start-cloud-preview.sh` sets `APP_ORIGIN` from the supplied URL before starting Next.js. The generated `SESSION_SECRET` signs demo sessions. Public visitors can select driver or host at `/login`, then follow `/how-it-works`.

## What to verify

- The homepage and fictional discovery results load on desktop and mobile.
- `/api/health/ready` reports ready in demo mode.
- The visitor can select a role, reserve a future slot, simulate payment, switch roles, and complete the session.
- An unrelated request origin is rejected, and public administrator impersonation is denied.

Demo data is temporary and browser-isolated. Free hosting can sleep after inactivity, so a first request may need time to wake the service. Changes to source files or local tests require an actual deployment before they appear at the public address.
