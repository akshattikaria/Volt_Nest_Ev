# Bounded local demonstration storage

The fictional `APP_MODE=demo` simulator uses a server-side SQLite allocation registry. A signed browser cookie only authorizes a workspace that the registry still considers active. Supabase and preview modes do not allocate simulator databases.

New workspaces reserve space before a cookie is issued. The default limits are 64 workspaces, a 1 MiB database per workspace and 160 MiB total reserved storage. Each workspace reservation includes a complete rollback-journal copy plus sidecar margin; the registry and its journal reserve another 16 MiB. Runtime databases use SQLite `max_page_count` and DELETE journaling, with one active lease per workspace. Both source and global hourly admission limits apply: production/public demos allow 20 creations per source and 60 globally per hour; private development allows 120 and 240 respectively.

Workspaces expire 24 hours after allocation. Switching driver/host personas preserves the workspace and its original expiry. Logout does not immediately delete data, and replaying an expired signed cookie does not restore access. Cleanup runs lazily during allocation and store acquisition, so an idle deployment needs no scheduled worker. Expired managed UUID databases and their sidecars are removed only when no live process holds their lease. Leases left by dead processes are reclaimed; a still-live process is never evicted on a timer. A conservative lease can temporarily leave capacity unavailable after unusual process/PID reuse; fail closed and investigate rather than deleting an active file.

Files that predate the registry are preserved and count toward capacity. Their old cookies are retired. Nonregular files and symlinks in a managed path fail closed. No unrelated file is deleted. Start browser tests with a fresh temporary `DEMO_DATA_DIR` so historical test files do not consume the new budget.

Optional configuration (integers, with bounded accepted ranges):

| Variable                         | Default                     |
| -------------------------------- | --------------------------- |
| `DEMO_MAX_WORKSPACES`            | `64`                        |
| `DEMO_WORKSPACE_MAX_BYTES`       | `1048576`                   |
| `DEMO_TOTAL_MAX_BYTES`           | `167772160`                 |
| `DEMO_WORKSPACE_TTL_HOURS`       | `24`                        |
| `DEMO_SOURCE_CREATIONS_PER_HOUR` | `20` public / `120` private |
| `DEMO_GLOBAL_CREATIONS_PER_HOUR` | `60` public / `240` private |
| `DEMO_TRUST_PROXY`               | `false`                     |

Only enable `DEMO_TRUST_PROXY=true` when the deployment operator has verified that the trusted proxy overwrites the source header. Otherwise all callers share the conservative source budget. The stored source value is an HMAC using the session signing secret; raw addresses are not stored. Global count and space limits apply regardless of source headers.

Exhausted creation limits return 429; exhausted storage/allocation capacity returns 503. The browser can retry later or start a new demonstration session after capacity is reclaimed. Production demos still require a private `SESSION_SECRET`, and administrator impersonation remains disabled. This is bounded, disposable demonstration persistence, not durable production storage, and it does not add a paid service or enable real charging payments.
