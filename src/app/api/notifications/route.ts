import { NextRequest, NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { context, supabase } from '@/lib/server/context';
import { DomainError } from '@/lib/domain';
import { limitedBody, requestOrigin } from '@/lib/server/request-security';
import {
  notificationInboxQuery,
  notificationInboxSchema,
  notificationMutationSchema,
  notificationReadResultSchema,
} from '@/lib/notifications';
export const dynamic = 'force-dynamic';
const headers = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };
const json = (value: unknown, status = 200) => NextResponse.json(value, { status, headers });
async function signedIn() {
  const c = await context();
  if (c.mode !== 'supabase') throw new DomainError('Notifications open with registration.', 503);
  if (!c.user) throw new DomainError('Sign in to see your notifications.', 401);
}
function failure(error: unknown) {
  if (error instanceof ZodError) return json({ error: 'Check the notification request.' }, 400);
  if (error instanceof DomainError) return json({ error: error.message }, error.status);
  console.error('Notification request failed');
  return json({ error: 'Notifications are unavailable. Please try again.' }, 500);
}
export async function GET(req: NextRequest) {
  try {
    await signedIn();
    const { pageSize, cursor } = notificationInboxQuery(req.nextUrl.searchParams);
    const { data, error } = await (
      await supabase()
    ).rpc('notification_inbox', {
      page_size: pageSize,
      before_created_at: cursor?.createdAt ?? null,
      before_id: cursor?.id ?? null,
    });
    if (error)
      throw new DomainError(
        'Notifications are unavailable. Please retry.',
        error.code === '42501' ? 403 : 503,
      );
    return json(notificationInboxSchema.parse(data));
  } catch (error) {
    return failure(error);
  }
}
export async function POST(req: NextRequest) {
  try {
    requestOrigin(req);
    await signedIn();
    const bytes = await limitedBody(req, 1024);
    let body: unknown;
    try {
      body = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      throw new DomainError('Send a valid notification request.');
    }
    const value = notificationMutationSchema.parse(body),
      client = await supabase();
    const { data, error } =
      value.action === 'read'
        ? await client.rpc('mark_notification_read', { notification_id: value.id })
        : await client.rpc('mark_all_notifications_read', { cutoff: value.cutoff });
    if (error)
      throw new DomainError(
        'That notification cannot be updated. Refresh your inbox and try again.',
        error.code === '42501' ? 403 : 400,
      );
    return json(notificationReadResultSchema.parse(data));
  } catch (error) {
    return failure(error);
  }
}
