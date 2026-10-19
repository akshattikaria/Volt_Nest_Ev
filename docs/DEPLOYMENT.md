# Deployment instructions

For the GitHub-backed **complete public demo** on Render Free, use [GITHUB-AND-RENDER.md](GITHUB-AND-RENDER.md) and the root `render.yaml`. No public demo deployment is complete until its returned HTTPS URL passes verification.

## Lowest-maintenance prelaunch

Use Vercel's eligible free tier for Next.js and Supabase's free project for PostgreSQL, Auth and Storage. Verify current free-tier limits and usage terms before a startup trial; set budget alerts if available. No live payment API is needed. Avoid buying a domain until branding checks and customer interest justify it.

1. Apply the migrations to a staging Supabase project and test auth confirmation, login/logout, listing ownership, moderation, upload rules and waitlist end to end.
2. Set `APP_MODE=supabase`, `NEXT_PUBLIC_SUPABASE_URL`, and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Vercel. Use a normal public anon key and never a service-role key.
3. Import the repository; framework: Next.js; root: project directory; Node: 24; install: `npm ci`; build: `npm run build`. No extra build adapter is needed.
4. Keep database `prelaunch=true`. Supabase mode does not expose local demo personas, and has no fictional seed data. The app UI also disables reservations there.
5. Configure the exact deployment origin in Supabase Auth site/redirect URLs (`/auth/callback`). Use HTTPS. The app's same-origin mutation checks depend on correct proxy host/origin forwarding.
6. Grant one verified account admin through SQL, then test denied access with a separate ordinary account.
7. Publish a working privacy contact, deletion procedure and retention period before soliciting real waitlist data. Add edge rate limiting/CAPTCHA before acquisition; current caps are basic abuse controls.
8. After reviewing the built result, deploy manually when authorized. This task has not performed that step.

Supabase free projects may pause after inactivity; verify current behavior and wake/recheck before sharing after exams. Monitor storage and database limits. Do not offer real reservable facilities without an operating/support plan.

## Full local demonstration

```bash
npm ci
npm run dev
```

For a production-built local demo, put a long random `SESSION_SECRET` in `.env.local`, keep `APP_MODE=demo`, run `npm run build` and `npm start`. Node must support `node:sqlite`. SQLite needs a writable persistent directory; `DEMO_DATA_DIR` overrides `.data`. Use one process and a single writable disk. Do not deploy SQLite demo mode to Vercel serverless functions: their filesystem is ephemeral/read-only and instances do not share SQLite.

A two-deployment portfolio setup is possible later: Supabase prelaunch on Vercel and a separately hosted single-instance demo with fake data. Keep databases, environment variables, origins and disclosures separate. No additional hosting is needed for local assessment.

## Backups and operations

For actual prelaunch data, export/back up the database and test restore according to your provider's facilities. Keep dependency updates, RLS checks and deployment smoke tests on a small weekly maintenance checklist. Never log financial credentials or session secrets. There is no background email sender, payout worker, hardware control or paid recurring service in this MVP.
