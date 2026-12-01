# Deploy the portfolio demo

`render.yaml` prepares one Render Free Node service running the interactive portfolio simulator. It uses `APP_MODE=demo`, `PUBLIC_DEMO=true`, ads disabled, and a generated `SESSION_SECRET`. Driver and host personas share each visitor's isolated browser workspace. Administrator personas require private non-production development.

The existing service address is https://voltnest-demo.onrender.com. The last recorded deployment was verified in preview mode on 16 November 2026. A configuration change or successful local build provides preparation evidence. Record the portfolio deployment's actual commit and public checks after deploying it.

## Release procedure

1. Run the application checks and inspect the release diff. Use [PROGRESS.md](PROGRESS.md) for the current results.
2. Push and review the release branch. Confirm the selected Render branch and source commit.
3. Review the Blueprint configuration. Keep the existing Free service and the generated session secret. Blueprint Auto Sync can apply configuration changes independently of service automatic deployment.
4. Use **Manual Deploy → Deploy latest commit** when the release source and environment are selected.
5. Wait for the selected deployment to become live and record its actual commit.
6. Request `/api/health/ready` and verify `status=ready`, `mode=demo`, and `reservationsEnabled=false`. The last field describes real charging reservations. Simulator booking actions run separately.
7. Complete the driver-to-host walkthrough on desktop and mobile. Check role switching, payment replay, receipts, protected administrator routes, and cross-origin rejection.

The start script derives `APP_ORIGIN` from Render's assigned HTTPS URL and binds to `0.0.0.0:$PORT`. Preserve that origin check when using another reverse proxy. Configure the exact browser-facing origin if the platform does not provide it.

## Local production smoke

```bash
APP_MODE=demo npm run build
APP_MODE=demo PUBLIC_DEMO=true APP_ORIGIN=http://localhost:3000 \
  SESSION_SECRET="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))')" \
  npm start
```

For persistent deployment settings, let the provider generate and retain the signing secret. Replacing it retires existing browser sessions.

## Storage and hosting behavior

Demo SQLite files are temporary. Restarts, redeploys, host spin-down, and workspace expiry can reset visitor data. Resource limits cap active workspaces and storage. Free hosting can sleep and has compute, build, and traffic quotas. Visitors should use fictional information while exploring the demo. [Demo resources](DEMO-RESOURCES.md)

## Separate backend configuration

`APP_MODE=supabase` requires provider configuration and all ten migrations through `202611140003_readiness.sql`. Its readiness RPC rejects an incomplete schema. Charging reservation and payment/session writes are closed in that mode. The local integration suite verifies the actual service interfaces. Hosted email, CAPTCHA, and provider operation need their own checks. [Database](DATABASE.md) · [Local integration](LOCAL-INTEGRATION.md)
