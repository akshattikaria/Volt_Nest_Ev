'use client';
import { useEffect, useState } from 'react';
import { Bell, Check, CheckCheck, Inbox, Loader2, RefreshCw, ShieldCheck } from 'lucide-react';
import {
  NotificationCursor,
  NotificationInbox,
  notificationInboxSchema,
  notificationReadResultSchema,
  safeNotificationHref,
} from '@/lib/notifications';
import { dateLabel } from '@/lib/domain';
import { Button } from './ui/button';
import { Feedback } from './actions';
const changedEvent = 'voltnest:notifications-changed';
async function readInbox(
  cursor: NotificationCursor | null = null,
  pageSize = 20,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams({ pageSize: String(pageSize) });
  if (cursor) {
    query.set('beforeCreatedAt', cursor.createdAt);
    query.set('beforeId', cursor.id);
  }
  const response = await fetch(`/api/notifications?${query}`, { cache: 'no-store', signal });
  if (!response.ok)
    throw new Error(
      response.status === 401
        ? 'Your session expired. Sign in again to see your notifications.'
        : 'Could not load notifications. Please try again.',
    );
  return notificationInboxSchema.parse(await response.json());
}
export function NotificationBell({ enabled }: { enabled: boolean }) {
  const [count, setCount] = useState<number | null>(null),
    [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    let pending = false;
    async function refresh() {
      if (document.visibilityState !== 'visible' || pending) return;
      pending = true;
      try {
        const result = await readInbox(null, 1, controller.signal);
        if (!controller.signal.aborted) {
          setCount(result.unreadCount);
          setFailed(false);
        }
      } catch {
        if (!controller.signal.aborted) {
          setCount(null);
          setFailed(true);
        }
      } finally {
        pending = false;
      }
    }
    void refresh();
    const timer = setInterval(() => void refresh(), 60_000);
    const listen = () => void refresh();
    document.addEventListener('visibilitychange', listen);
    window.addEventListener(changedEvent, listen);
    return () => {
      controller.abort();
      clearInterval(timer);
      document.removeEventListener('visibilitychange', listen);
      window.removeEventListener(changedEvent, listen);
    };
  }, [enabled]);
  if (!enabled) return null;
  const label =
    count === null
      ? 'Notifications'
      : count === 0
        ? 'Notifications, no unread notifications'
        : `Notifications, ${count} unread`;
  return (
    <a
      href="/notifications"
      className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-stone-200 text-teal-900 hover:bg-teal-50"
      aria-label={label}
      title={failed ? 'Refresh unavailable. Open your inbox to retry.' : 'Notifications'}
    >
      <Bell size={19} aria-hidden="true" />
      {count !== null && count > 0 && (
        <span
          className="absolute -right-1 -top-1 flex min-h-5 min-w-5 items-center justify-center rounded-full bg-teal-800 px-1 text-[9px] font-semibold text-white"
          aria-hidden="true"
        >
          {count > 99 ? '99+' : count}
        </span>
      )}
    </a>
  );
}
export function NotificationsInbox({
  initial,
  initialError = '',
  administrator = false,
}: {
  initial: NotificationInbox | null;
  initialError?: string;
  administrator?: boolean;
}) {
  const [inbox, setInbox] = useState(initial),
    [error, setError] = useState(initialError),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  async function load(more = false) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const next = await readInbox(more ? inbox?.nextCursor : null);
      setInbox((previous) =>
        more && previous
          ? {
              ...next,
              cutoff: previous.cutoff,
              items: [
                ...previous.items,
                ...next.items.filter((item) => !previous.items.some((old) => old.id === item.id)),
              ],
            }
          : next,
      );
      window.dispatchEvent(new Event(changedEvent));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load notifications.');
    } finally {
      setBusy(false);
    }
  }
  async function mark(id?: string) {
    if (!inbox) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          id ? { action: 'read', id } : { action: 'read_all', cutoff: inbox.cutoff },
        ),
      });
      if (!response.ok)
        throw new Error(
          response.status === 401
            ? 'Your session expired. Sign in again.'
            : 'Could not update notifications. Refresh and try again.',
        );
      const result = notificationReadResultSchema.parse(await response.json()),
        readAt = new Date().toISOString();
      setInbox((previous) =>
        previous
          ? {
              ...previous,
              unreadCount: result.unreadCount,
              items: previous.items.map((item) =>
                (id ? item.id === id : Date.parse(item.createdAt) <= Date.parse(previous.cutoff))
                  ? { ...item, readAt: item.readAt ?? readAt }
                  : item,
              ),
            }
          : previous,
      );
      setMessage(id ? 'Notification marked as read.' : 'Notifications marked as read.');
      window.dispatchEvent(new Event(changedEvent));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not update notifications.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page max-w-4xl">
      <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="eyebrow">A little more connected</span>
          <h1 className="my-4 flex items-center gap-3 text-3xl font-semibold">
            <Bell className="text-teal-700" />
            Your notifications
          </h1>
          <p className="text-sm leading-6 muted">
            Application updates and account requests, in one place.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" disabled={busy} onClick={() => void load()}>
            <RefreshCw size={15} />
            Refresh
          </Button>
          <Button
            variant="outline"
            disabled={busy || !inbox?.unreadCount}
            onClick={() => void mark()}
          >
            <CheckCheck size={15} />
            Mark all as read
          </Button>
        </div>
      </div>
      {administrator && (
        <aside className="mb-5 flex items-start gap-3 rounded-xl border border-teal-100 bg-teal-50 p-4 text-xs leading-6 text-teal-900">
          <ShieldCheck className="mt-1 shrink-0" size={18} />
          <p>
            Administrator notifications require verified two-factor authentication.{' '}
            <a href="/account/security" className="underline">
              Verify your administrator session
            </a>{' '}
            to see restricted review alerts.
          </p>
        </aside>
      )}
      <Feedback error={error} message={message} />
      {busy && (
        <p role="status" className="mb-4 flex items-center gap-2 text-xs text-teal-800">
          <Loader2 size={15} className="animate-spin" />
          Updating notifications…
        </p>
      )}
      {inbox && (
        <p className="mb-4 text-xs muted">
          {inbox.unreadCount} unread {inbox.unreadCount === 1 ? 'notification' : 'notifications'}
        </p>
      )}
      {inbox?.items.length ? (
        <ul className="space-y-3" aria-label="Notification inbox">
          {inbox.items.map((item) => (
            <li
              key={item.id}
              className={`panel p-5 ${item.readAt ? '' : '!border-teal-200 bg-teal-50/30'}`}
            >
              <div className="flex items-start gap-3">
                <span
                  className={`mt-2 h-2 w-2 shrink-0 rounded-full ${item.readAt ? 'bg-stone-200' : 'bg-teal-700'}`}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold">{item.title}</h2>
                    <span className="text-[10px] text-stone-500">
                      {item.readAt ? 'Read' : 'Unread'}
                    </span>
                  </div>
                  <p className="my-2 text-sm leading-7 text-stone-600">{item.body}</p>
                  <time dateTime={item.createdAt} className="text-[10px] muted">
                    {dateLabel(item.createdAt)}
                  </time>
                  <div className="mt-4 flex flex-wrap items-center gap-4">
                    <a
                      href={safeNotificationHref(item.href)}
                      className="text-xs font-semibold text-teal-800 underline underline-offset-4"
                    >
                      View update
                    </a>
                    {!item.readAt && (
                      <Button
                        variant="ghost"
                        className="!min-h-8 !px-2 !text-xs"
                        disabled={busy}
                        onClick={() => void mark(item.id)}
                      >
                        <Check size={13} />
                        Mark as read
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      ) : inbox && !error ? (
        <section className="panel py-14 text-center">
          <Inbox size={34} className="mx-auto mb-5 text-teal-700" />
          <h2 className="text-xl font-semibold">You’re all caught up.</h2>
          <p className="mx-auto mt-3 max-w-md text-sm leading-7 muted">
            Updates about your application, listing and privacy requests will appear here when
            there’s something to review.
          </p>
          <a href="/dashboard" className="mt-5 inline-block text-sm text-teal-800 underline">
            Back to your dashboard
          </a>
        </section>
      ) : (
        !inbox &&
        !error && (
          <div className="panel space-y-4 p-6" role="status" aria-label="Loading notifications">
            <div className="skeleton h-5 w-2/3 rounded" />
            <div className="skeleton h-12 rounded" />
          </div>
        )
      )}
      {inbox?.nextCursor && (
        <div className="mt-6 text-center">
          <Button variant="outline" disabled={busy} onClick={() => void load(true)}>
            Load older notifications
          </Button>
        </div>
      )}
      <p className="mt-6 text-[10px] leading-6 muted">
        Notifications are shown in your account. Email notifications are not enabled.
      </p>
    </div>
  );
}
