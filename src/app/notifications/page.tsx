import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { NotificationsInbox } from '@/components/notifications';
import { notificationInboxSchema, type NotificationInbox } from '@/lib/notifications';
import { context, supabase } from '@/lib/server/context';
export const metadata: Metadata = {
  title: 'Notifications',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';
export default async function NotificationsPage() {
  const c = await context();
  if (c.mode !== 'supabase')
    return (
      <div className="page max-w-2xl py-16">
        <span className="eyebrow">Your updates</span>
        <h1 className="my-5 text-3xl font-semibold">Notifications open with registration.</h1>
        <p className="text-sm leading-7 muted">
          {c.mode === 'demo'
            ? 'The fictional demonstration does not create real notifications. Simulated activity remains available in your demo dashboard.'
            : 'Application and account updates will appear here once registration opens.'}
        </p>
        <a
          href={c.mode === 'demo' ? '/dashboard' : '/how-it-works'}
          className="mt-5 inline-block text-sm text-teal-800 underline"
        >
          {c.mode === 'demo' ? 'Back to the demo dashboard' : 'How VoltNest works'}
        </a>
      </div>
    );
  if (!c.user) redirect('/login?next=/notifications');
  let initial: NotificationInbox | null = null,
    initialError = '';
  try {
    const { data, error } = await (
      await supabase()
    ).rpc('notification_inbox', { page_size: 20, before_created_at: null, before_id: null });
    if (error) throw new Error('Notification service unavailable');
    initial = notificationInboxSchema.parse(data);
  } catch {
    initialError = 'Could not load notifications. Please try refreshing your inbox.';
  }
  return (
    <NotificationsInbox
      initial={initial}
      initialError={initialError}
      administrator={c.user.role === 'admin'}
    />
  );
}
