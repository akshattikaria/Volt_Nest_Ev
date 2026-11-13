import { z } from 'zod';

export const notificationKinds = [
  'application_submitted',
  'application_approved',
  'application_changes_requested',
  'application_rejected',
  'privacy_requested',
  'privacy_fulfilled',
  'privacy_rejected',
  'publication_suspended',
  'publication_reinstated',
] as const;

/** Notification links come from known product events, never arbitrary destinations. */
export function safeNotificationHref(value: string): string {
  if (['/host', '/admin', '/account', '/account/security', '/notifications'].includes(value))
    return value;
  if (
    /^\/host\/listings\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/edit$/i.test(
      value,
    )
  )
    return value;
  return '/notifications';
}
const timestamp = z.iso.datetime({ offset: true });
export const notificationCursorSchema = z.object({ createdAt: timestamp, id: z.uuid() });
export const notificationSchema = z.object({
  id: z.uuid(),
  kind: z.enum(notificationKinds),
  title: z.string().min(1).max(160),
  body: z.string().max(1000),
  href: z.string().max(200).transform(safeNotificationHref),
  createdAt: timestamp,
  readAt: timestamp.nullable(),
  adminScoped: z.boolean(),
});
export const notificationInboxSchema = z.object({
  items: z.array(notificationSchema).max(50),
  unreadCount: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
  nextCursor: notificationCursorSchema.nullable(),
  cutoff: timestamp,
});
export const notificationMutationSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('read'), id: z.uuid() }),
  z.object({ action: z.literal('read_all'), cutoff: timestamp }),
]);
export const notificationReadResultSchema = z.object({
  updatedCount: z.number().int().nonnegative(),
  unreadCount: z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER),
});
export function notificationInboxQuery(params: URLSearchParams) {
  const pageSize = z.coerce
    .number()
    .int()
    .min(1)
    .max(50)
    .parse(params.get('pageSize') ?? '20');
  const createdAt = params.get('beforeCreatedAt'),
    id = params.get('beforeId');
  const cursor =
    createdAt !== null || id !== null ? notificationCursorSchema.parse({ createdAt, id }) : null;
  return { pageSize, cursor };
}
export type VoltNestNotification = z.infer<typeof notificationSchema>;
export type NotificationCursor = z.infer<typeof notificationCursorSchema>;
export type NotificationInbox = z.infer<typeof notificationInboxSchema>;
