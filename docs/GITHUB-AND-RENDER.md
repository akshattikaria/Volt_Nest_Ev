# Release history

Repository: https://github.com/akshattikaria/Volt_Nest_Ev. Live demo: https://voltnest-demo.onrender.com.

| Date             | Commit    | What was deployed                                             |
| ---------------- | --------- | ------------------------------------------------------------- |
| 19 October 2026  | `e7965a2` | First interactive demo                                        |
| 13 November 2026 | `0c8ba74` | Account backend and read-only preview (PR 1)                  |
| 15 November 2026 | `b8087c5` | Audit remediation (PR 2)                                      |
| 16 November 2026 | `0d9b836` | Discovery navigation fix (PR 3)                               |
| 1 December 2026  | `319e209` | Portfolio release with the interactive driver-to-host demo    |
| 30 December 2026 | `af3f513` | Demo recording, wording cleanup and dependency updates (PR 4) |
| 30 December 2026 | `6418c75` | Fix for lost early clicks on the demo login page (PR 5)       |

Dates and commits come from the repository's GitHub deployment records. Deployment steps are in [DEPLOYMENT.md](DEPLOYMENT.md).

Work happens on a branch from current `main`, goes through a pull request with passing checks, and keeps existing history. Merging a `render.yaml` change can redeploy the service on its own, because Render Blueprint Auto Sync is separate from service automatic deploys.
