# Deployment

The original demo was deployed on Render Free at https://voltnest-demo.onrender.com on 19 October 2026. v2 is a source-code upgrade only; the existing service is not changed during development. Its current public reachability must be checked when a future deployment is performed.

## Preserve the live service

Publish v2 on a separate branch/PR. Render Blueprint Auto Sync can apply a changed render.yaml even when service automatic deploys are off. Do not merge/sync the new configuration until intentionally replacing the demo. The updated render.yaml prepares one Free Node web service in credential-free preview mode; it creates no database, disk or paid add-on.

## Replace the demo later

1. Complete checks and inspect the release branch. Merge deliberately when ready, or choose the reviewed release branch in Render.
2. In the Blueprint review, verify one Free web service and no paid resources. Apply only when ready. The proposed configuration uses `APP_MODE=preview`, with ads off. The start script derives APP_ORIGIN from Render's actual external HTTPS URL and binds `0.0.0.0:$PORT`.
3. Wait for a terminal live deploy and verify the actual returned URL. Health path is `/api/health/ready`. Product preview should return closed signup/waitlist states, no fictitious public listings and no ad-network requests.
4. Later configure Supabase and the setup gates in [V2-SETUP.md](V2-SETUP.md); change APP_MODE deliberately to supabase and redeploy. Reservations remain closed at API and DB boundaries.
5. Keep service auto-deploy off if you want deliberate releases; also review Blueprint Auto Sync separately. Never expose a deploy-hook URL.

For local production verification: `APP_MODE=preview npm run build` then `APP_MODE=preview npm start`. For simulator verification choose APP_MODE=demo and a random SESSION_SECRET; public admin impersonation remains disabled.

No paid infrastructure is required to test code. Free Render may sleep; Supabase free project inactivity/quotas and email provider limits must be checked when activated. No uninterrupted-availability promise is made. Use encrypted backups and test restore before storing meaningful real data.
