# Photo admission and cleanup

New private charger photos require a verified account and exact-origin request. The server obtains a service-only `server_photo_upload` reservation before reading the multipart body or decoding image pixels. Ordinary users cannot invoke this RPC, change its tables, or write directly to Storage. The API obtains the owner ID from the verified session.

The `photo_upload_policy` singleton sets initial free-tier limits:

| Budget                             | Account | Global  |
| ---------------------------------- | ------- | ------- |
| Objects                            | 60      | 500     |
| Stored/reserved bytes              | 30 MiB  | 256 MiB |
| Upload attempts per hour           | 20      | 100     |
| Concurrent processing reservations | 2       | 4       |

An operator may adjust these bounded database settings after reviewing provider quotas. No browser exposes a policy editor. Admissions use a PostgreSQL transaction/advisory lock across server instances. Each pending request reserves the worst-case 5 MiB; all existing private-bucket objects count, including legacy keys. Unknown legacy sizes conservatively consume 5 MiB. Failed attempts remain in the hourly count. Missing migrations or unavailable admission checks fail closed.

Bodies are capped at 6 MiB and 45 seconds; each file is capped at 5 MiB. Static JPG/PNG/WebP images are decoded, constrained to 24 million input pixels, rotated and resized to at most 2400×2400, and re-encoded as WebP with metadata removed. Image processing has a ten-second timeout. Privileged provider requests have a fifteen-second deadline. The final output must fit its reservation. Finalization verifies the Storage object exists, records its actual byte count, and marks it ready before returning a signed preview through the user's ordinary Storage client.

Each upload first attempts bounded cleanup of at most three objects. The database claims expired five-minute pending reservations and ready photos older than 24 hours only if no application references them. A per-owner lock and trigger prevent references from being attached while deletion is claimed. The server deletes claimed keys through the Storage API, then acknowledges removal only after the object metadata is absent. Failed cleanup retains the budget charge and can retry after five minutes. No direct SQL object deletion is used by the application. Successful deletion tombstones remain for at least 24 hours so cleanup cannot erase recent attempt accounting.

This is lazy cleanup: an entirely idle site does not delete orphan objects until another upload occurs. Referenced application photos, including draft evidence, are preserved. Detached photos become eligible after the retention window; a user should save their draft rather than leave an unsaved upload in a browser indefinitely. Failed sign-only previews retain their finalized photo for retry/cleanup. Existing unparseable legacy keys consume budget but are not blindly deleted. Broader account deletion and retention remain operator responsibilities.

Expired upload workers cannot finalize reclaimed reservations. Provider timeouts and process crashes may leave temporary charges until cleanup; they never grant extra storage capacity. These controls bound application admission, not the total number of incoming HTTP connections or upstream bandwidth; keep hosting/provider protections and inspect quota errors before changing limits.

Tests include route-helper denial before body/decode, failure reconciliation, nested ownership/cleanup guards, legacy accounting, and two truly concurrent PostgreSQL connections competing for one remaining processing reservation. Full local Supabase CI additionally verifies actual Storage upload and a configured admission rejection.
