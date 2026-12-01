# Security boundaries

> Portfolio context. Public driver and host personas operate inside isolated synthetic demo workspaces. Administrator simulation requires private development. The Supabase controls below describe the separate account/application backend. Current release evidence lives in [PROGRESS.md](PROGRESS.md).

## Identity and authorization

Supabase sessions are validated server-side with auth.getUser and refreshed in the proxy. The authentication callback exchanges its PKCE code first, preserving the pending verifier when an older browser session has been revoked. Authentication cookies are HTTP-only, SameSite and secure in production. Users cannot grant themselves admin through profile or registration metadata. Administrative SQL/RLS operations require both an operator-provisioned admin flag and AAL2. Private pages and APIs are excluded from indexing and shared caching.

The fictional demo has signed, HTTP-only workspace cookies; these never authorize Supabase access. Production-built demos deny admin impersonation. Preview has no identity or data-write fallback. Production mode must be explicitly configured.

## Input and public writes

Mutations require exact configured same-origin requests. Actual streamed body limits are enforced rather than trusting Content-Length. Zod validates HTTP inputs and database functions validate critical constraints independently. Authentication CAPTCHA is verified by Supabase exactly once; public lead forms use independent server verification. Missing production configuration fails closed.

Anonymous waitlist writes use a service-only function after verification and durable source/global rate checks; raw anonymous RPC access cannot bypass that boundary. Source IPs are HMAC-hashed with a server secret; the deployment must overwrite trusted proxy headers. CAPTCHA, rate limits and monitoring are layered controls, not guarantees.

## Photos and data minimization

New images are decoded and re-encoded as bounded WebP, stripping EXIF and rejecting unsupported/animated/oversized content. Users cannot directly upload unsanitized objects through Storage policies. Draft assets live in a private bucket; owners and authorized admins can view them, and only references belonging to approved applications/listings become eligible for public signed URLs. Legacy previously public images remain to avoid destructive link changes; new uploads to that legacy bucket are prohibited.

Residential public coordinates are approximate. Do not collect private entry codes, precise residential addresses, identity documents or unrelated sensitive information in listing descriptions. Content approval does not certify physical charger safety or functionality.

## Charging and history

Production prelaunch rejects all booking/payment/session mutation paths. Future charging fees are paid directly to hosts; this release collects no real money and does not verify external payments. The isolated simulator retains backend-authoritative holds, idempotent payment simulations and an audit ledger. Historical financial snapshots remain unchanged; zero commission applies prospectively.

## Browser and advertising

A per-response nonce CSP constrains scripts, framing, connections and form targets. Required map/image/CAPTCHA sources are explicit where applicable. Advertising is disabled by default, limited to anonymous public content and gated by Google CMP signals plus the site's preference. Private navigation loads a new document. Hosted CMP/AdSense integration and exact CSP needs require live QA before activation; no custom preference widget is claimed to be a certified CMP.

## Privacy and operations

Account exports are owner-scoped and exclude privileged secrets. Deletion/export requests create an authenticated reviewable queue; a request is not a promise that data was already deleted. Operators must actually execute approved deletion/retention work, including Storage cleanup, and record the outcome. Waitlist withdrawal requires an authenticated account with the same verified email. No marketing email worker is supplied.

Use real contact/retention information before collection, inspect provider quotas and logs, keep encrypted backups outside Git and rehearse restore. Never log tokens, passwords, QR enrollment secrets, raw images or personal-data payloads. Hosted Auth, SMTP, Storage/CAPTCHA QA remains necessary even after local SQL tests pass.
