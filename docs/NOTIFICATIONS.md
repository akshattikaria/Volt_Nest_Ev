# In-app account notifications

Notifications belong to signed-in Supabase accounts. Preview and fictional demo modes do not invent inbox records, and advertisements never appear in the inbox. Application state changes and privacy requests generate updates in the same database transaction as the action.

## Events and privacy

- Application submitted: notify administrators that a review is waiting.
- Application approved, changes requested or rejected: notify its owner and link to their application.
- New privacy request: notify administrators about the processing queue.
- Privacy request fulfilled or rejected: notify its owner about the recorded outcome. This does not itself delete an account.

Records contain generic account-update text and links, not private host entry instructions, user email addresses or review evidence. Database-generated internal links are validated again in the app. Notification creation is deduplicated by recipient and immutable source event. Existing historical activity is not replayed into inboxes when the migration is applied.

RLS and RPCs expose only the recipient's records. Administrator notifications additionally require the current administrator flag and an AAL2 session; removing privileges or dropping to AAL1 hides those records and their unread counts. API endpoints use the verified ordinary user session, never a service-role client.

## Inbox behavior

The bell loads only for signed-in Supabase users. It refreshes while the tab is visible at most once per minute, without a Realtime subscription or background service. The inbox supports stable cursor pagination, retry/error states, marking a single notification as read, and marking the records up to the inbox's server cutoff as read. Newer updates remain unread. Read operations are idempotent.

Account export includes the caller's currently visible notifications. Notifications are removed by the existing profile/application/privacy record cascades; application audit history remains separately maintained. Configure actual retention and account deletion operations before gathering real customer data.

## Email preparation

`src/lib/notification-email.ts` prepares escaped HTML/plain-text transactional templates with same-origin account links. It does not send mail, enqueue deliveries or connect to an SMTP provider. Authentication emails in the integration tests are captured locally by Mailpit. A future notification-mail adapter needs explicit provider configuration, delivery/retry policy, preferences and testing before activation; no marketing sender is introduced here.
