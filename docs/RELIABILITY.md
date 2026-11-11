# Workflow recovery and keyboard navigation

This coding sprint addresses concrete obstacles in the prelaunch product. It does not deploy the branch, activate providers, enable advertisements or open real charging reservations.

## Administrative work

Applications, privacy requests and waitlist entries load independently through `GET /api/prelaunch/queue` and the additive `prelaunch_admin_queue` RPC. Each queue has separate pages, totals, filters, refresh, loading and error feedback. A queue can be browsed even when another queue has no results. Filters are only applied on Search; changing an unsubmitted input does not silently affect Previous, Next or Refresh. A successful review reloads the applied queue while retaining the other queues' current pages.

Both HTTP and PostgreSQL boundaries restrict access. The database independently checks the current administrator flag and AAL2, validates query bounds and queue-specific statuses, and returns only a bounded page. Uploaded application photos continue to use short-lived signed URLs under existing private Storage rules.

Account history distinguishes a user's request from the operator's recorded outcome. A fulfilled deletion request is still an operator's recorded decision; this release does not add an automatic deletion worker. Changing account interest from host-only to driver/both selects a valid vehicle category instead of leaving a disabled 'not applicable' value selected.

## Search and actions

Shared and browser-history discovery links with stale page numbers recover to a valid page and update the URL. Supabase results use the backend's current total and request the corrected page. Changing filters resets pagination, and stale requests are aborted. Selected vehicle filters expose their pressed state to assistive technology.

An action rejected by the backend leaves its confirmation dialog open with the error inside the active dialog and an enabled retry button. Reopening a confirmation clears the previous attempt's message. Destructive actions still require explicit confirmation; no action is treated as successful before the backend responds.

## Keyboard access

The first keyboard link skips repeated navigation and focuses the main content. The mobile navigation is a disclosure with a real controlled panel, expanded state and ordinary link navigation. Escape closes it and returns focus to its trigger. Moving focus or clicking outside closes it; resizing to desktop closes it and moves focus to visible content. Exact current-page links expose `aria-current="page"`.

## Regression coverage

The fast unit suite validates queue query boundaries; disposable SQL tests exercise actual role/MFA access and more than one page of data in each queue. Playwright covers stale discovery/history URLs, filter reset, dialog failure/retry and keyboard navigation on desktop/mobile. The real local Supabase suite covers server-backed search recovery and independent admin queues with genuine administrator MFA. These tests run in GitHub Actions without requiring a founder's laptop to run Docker. Current executed results are recorded in [PROGRESS.md](PROGRESS.md).
