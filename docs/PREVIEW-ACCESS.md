# Opening the existing app from another computer

## What was checked

The ChatGPT workspace and the user's Windows laptop are different machines. `localhost` and `127.0.0.1` refer to the machine running the browser. `0.0.0.0` is a server bind address; it is not an externally accessible website address.

At the start of the access investigation, no app process was listening on port 3000. The temporary QA servers had been stopped after the initial implementation. Dependencies were present, `APP_MODE` defaulted to `demo`, and missing Supabase keys did not block that mode. Both npm server scripts already bind to `0.0.0.0`.

The development server was restarted on `0.0.0.0:3000`. `/login` and `/api/snapshot` responded HTTP 200. An actual Chromium session in the workspace successfully selected the driver persona, loaded the dashboard, changed the discovery city, reserved a future slot and paid a simulated deposit, with zero uncaught browser errors. Those are internal checks, not proof that a user's external browser can reach the app.

The available environment status and tools expose no supported inbound HTTP forwarding URL or forwarding operation. No Codespaces/Gitpod/Replit preview URL is configured. The Web preview's external "Open in" control is outside the VoltNest source; the app does not contain a hardcoded login URL pointing to localhost. The localhost address shown by Next.js is its normal local console address, not a public URL. A browser-facing forwarding service or separate host is still needed.

The development server is left running for continued workspace testing. It can stop when this execution environment stops or is recycled. Logs for this diagnostic run are `/tmp/voltnest-preview.log`.

## Prepared free cloud demo option (not deployed)

`render.yaml` and `scripts/start-cloud-preview.sh` describe a Render Free web service running the **existing Next.js app**, unchanged, in full demo mode. No service has been provisioned and no source has been uploaded. Adding a YAML file is not deployment.

The plan uses:

- Node 24 and `npm ci --include=dev && npm run build`.
- The existing `npm start` command, binding to `0.0.0.0` on Render's assigned port.
- A generated session-signing secret, demo mode, and a temporary server-side SQLite directory.
- Render's assigned HTTPS origin for the existing request-origin checks.
- Manual deploys only; automatic deploys are disabled.
- No paid database, persistent disk, payment gateway, or Supabase credentials.

The start script was also tested locally against the existing production build on a separate port: the login page returned HTTP 200, production demo authentication worked, and an unrelated request origin was rejected with HTTP 403. Shell syntax and YAML/Markdown formatting checks passed. This does not verify a Render deployment or external reachability.

This option preserves driver/host/admin demos and the entire simulated booking flow. It starts with fresh fictional demo data and does not copy local databases, credentials or real data. The original workspace database files remain untouched.

**Approval is required before creating an Internet-accessible service.** Render is discoverable as an integration but was not connected at the time of this investigation. Hosting additionally needs an accessible Git repository or other source transfer supported by the connected Render integration. Source is currently committed locally with no remote configured. Keep the source repository private if a repository is created; hosting a public app does not require making its source public.

After the user authorizes public demo hosting and the necessary account/source access is available, create only the Free service from this configuration. Never select a paid plan or add a payment method. Verify the returned HTTPS URL from outside this workspace and rerun login, role switching, booking and payment tests against that URL before calling access fixed. Do not invent a `*.onrender.com` URL before the service exists.

## Free-tier limitations

According to [Render's Free service documentation](https://render.com/docs/free), checked during this investigation:

- A service sleeps after 15 minutes without traffic; waking can take about a minute.
- SQLite data on its ephemeral filesystem is lost on a restart, redeploy or spin-down. It is suitable for throwaway demo sessions, not durable production booking data.
- Free instance hours, build minutes and bandwidth have quotas. With no payment method, exceeding quotas can suspend the service/builds instead of charging for supplements. Do not add payment details; check account limits before deployment.

A continuously durable booking service would use properly reviewed production storage. The existing Vercel/Supabase prelaunch deployment intentionally disables bookings, so it is not the best option for immediately testing the complete demo.

If public exposure is unwanted, an authenticated GitHub Codespaces environment with a **private forwarded port** is an alternative, subject to the user's account quota. It also requires an account/repository and has not been created or verified here.
