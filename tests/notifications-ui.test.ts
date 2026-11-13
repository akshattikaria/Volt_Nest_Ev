import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { NextRequest } from 'next/server';
import { NotificationsInbox, NotificationBell } from '../src/components/notifications';
import { GET, POST } from '../src/app/api/notifications/route';
import {
  notificationInboxQuery,
  notificationInboxSchema,
  safeNotificationHref,
  type NotificationInbox,
} from '../src/lib/notifications';

const backend = vi.hoisted(() => ({
  mode: 'supabase' as string,
  user: { id: '10000000-0000-4000-a000-000000000001', role: 'driver' } as {
    id: string;
    role: string;
  } | null,
  rpc: vi.fn(),
}));
vi.mock('@/lib/server/context', () => ({
  context: async () => ({ mode: backend.mode, user: backend.user }),
  supabase: async () => ({ rpc: backend.rpc }),
}));
const noticeId = '10000000-0000-4000-a000-000000000002';
const timestamp = '2026-11-10T10:30:00Z';
function inbox(): NotificationInbox {
  return {
    items: [
      {
        id: noticeId,
        kind: 'application_changes_requested',
        title: 'Changes requested',
        body: 'Open your application for review feedback.',
        href: '/host',
        createdAt: timestamp,
        readAt: null,
        adminScoped: false,
      },
    ],
    unreadCount: 1,
    nextCursor: null,
    cutoff: timestamp,
  };
}
function request(
  method: 'GET' | 'POST',
  body?: object | string,
  origin = 'https://voltnest.example',
) {
  return new NextRequest('https://voltnest.example/api/notifications', {
    method,
    headers: { Origin: origin, 'Content-Type': 'application/json' },
    ...(method === 'POST' ? { body: typeof body === 'string' ? body : JSON.stringify(body) } : {}),
  });
}
beforeEach(() => {
  backend.mode = 'supabase';
  backend.user = { id: '10000000-0000-4000-a000-000000000001', role: 'driver' };
  backend.rpc.mockReset();
  vi.stubEnv('APP_ORIGIN', 'https://voltnest.example');
});

afterEach(() => vi.unstubAllEnvs());

describe('notification inbox presentation', () => {
  it('renders actionable unread updates and no email-delivery claim', () => {
    const html = renderToStaticMarkup(createElement(NotificationsInbox, { initial: inbox() }));
    expect(html).toContain('Changes requested');
    expect(html).toContain('1 unread notification');
    expect(html).toContain('Mark as read');
    expect(html).toContain('href="/host"');
    expect(html).toContain('Email notifications are not enabled.');
  });
  it('shows an empty inbox without fabricating notifications', () => {
    const html = renderToStaticMarkup(
      createElement(NotificationsInbox, { initial: { ...inbox(), items: [], unreadCount: 0 } }),
    );
    expect(html).toContain('You’re all caught up.');
    expect(html).toContain('0 unread notifications');
    expect(html).not.toContain('Changes requested');
  });
  it('escapes message text, sanitizes links, and distinguishes read messages', () => {
    const fixture = inbox();
    fixture.items[0] = {
      ...fixture.items[0],
      title: '<script>alert(1)</script>',
      href: 'https://untrusted.invalid',
      readAt: timestamp,
    };
    const html = renderToStaticMarkup(createElement(NotificationsInbox, { initial: fixture }));
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('href="/notifications"');
    expect(html).not.toContain('untrusted.invalid');
    expect(html).not.toContain('>Mark as read<');
  });
  it('offers retry feedback and an administrator MFA reminder without hidden counts', () => {
    const html = renderToStaticMarkup(
      createElement(NotificationsInbox, {
        initial: null,
        initialError: 'Could not load notifications.',
        administrator: true,
      }),
    );
    expect(html).toContain('Could not load notifications.');
    expect(html).toContain('Refresh');
    expect(html).toContain('/account/security');
    expect(html).not.toContain('unread notifications');
  });
  it('does not render a polling bell for anonymous or demonstration pages', () => {
    expect(renderToStaticMarkup(createElement(NotificationBell, { enabled: false }))).toBe('');
  });
});

describe('notification request boundary', () => {
  it('rejects external and malformed notification targets without blocking valid account links', () => {
    for (const path of [
      'https://untrusted.invalid',
      '//untrusted.invalid',
      '/\\untrusted.invalid',
      '/api/action',
      '/account?redirect=https://untrusted.invalid',
    ])
      expect(safeNotificationHref(path)).toBe('/notifications');
    expect(safeNotificationHref(`/host/listings/${noticeId}/edit`)).toBe(
      `/host/listings/${noticeId}/edit`,
    );
    expect(safeNotificationHref('/admin')).toBe('/admin');
  });
  it('requires complete, validated cursors and bounds the page size', () => {
    expect(notificationInboxQuery(new URLSearchParams())).toEqual({ pageSize: 20, cursor: null });
    expect(() => notificationInboxQuery(new URLSearchParams('pageSize=51'))).toThrow();
    expect(() => notificationInboxQuery(new URLSearchParams(`beforeId=${noticeId}`))).toThrow();
    expect(() =>
      notificationInboxQuery(new URLSearchParams('beforeCreatedAt=not-a-date&beforeId=bad')),
    ).toThrow();
  });
  it('accepts SQL timestamps with offsets while rejecting malformed server payloads', () => {
    const fixture = inbox();
    fixture.items[0].createdAt = '2026-11-10T16:00:00+05:30';
    expect(notificationInboxSchema.parse(fixture).items[0].createdAt).toBe(
      '2026-11-10T16:00:00+05:30',
    );
    expect(() => notificationInboxSchema.parse({ ...fixture, unreadCount: -1 })).toThrow();
  });
  it('returns no fictional inbox in preview or demo', async () => {
    for (const mode of ['preview', 'demo']) {
      backend.mode = mode;
      expect((await GET(request('GET'))).status).toBe(503);
    }
    expect(backend.rpc).not.toHaveBeenCalled();
  });
  it('requires authentication before calling the database', async () => {
    backend.user = null;
    expect((await GET(request('GET'))).status).toBe(401);
    expect(backend.rpc).not.toHaveBeenCalled();
  });
  it('fetches the caller inbox with private no-store responses', async () => {
    backend.rpc.mockResolvedValue({ data: inbox(), error: null });
    const response = await GET(request('GET'));
    expect(response.status).toBe(200);
    expect(response.headers.get('cache-control')).toContain('private, no-store');
    expect(response.headers.get('x-robots-tag')).toContain('noindex');
    expect(backend.rpc).toHaveBeenCalledWith('notification_inbox', {
      page_size: 20,
      before_created_at: null,
      before_id: null,
    });
    expect(await response.json()).toMatchObject({ unreadCount: 1 });
  });
  it.each(['publication_suspended', 'publication_reinstated'] as const)(
    'serves %s updates through the validated inbox endpoint',
    async (kind) => {
      const fixture = inbox();
      fixture.items[0] = {
        ...fixture.items[0],
        kind,
        title: 'Listing visibility updated',
        body: 'Open your private application to read the operator note.',
        href: `/host/listings/${noticeId}/edit`,
      };
      backend.rpc.mockResolvedValue({ data: fixture, error: null });
      const response = await GET(request('GET'));
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        items: [{ kind, href: `/host/listings/${noticeId}/edit`, adminScoped: false }],
      });
    },
  );
  it('rejects foreign origins and oversized bodies before mutation', async () => {
    expect(
      (await POST(request('POST', { action: 'read', id: noticeId }, 'https://untrusted.invalid')))
        .status,
    ).toBe(403);
    expect((await POST(request('POST', ' '.repeat(1025)))).status).toBe(413);
    expect(backend.rpc).not.toHaveBeenCalled();
  });
  it('routes a read acknowledgment through the session-scoped RPC', async () => {
    backend.rpc.mockResolvedValue({ data: { updatedCount: 1, unreadCount: 0 }, error: null });
    const response = await POST(request('POST', { action: 'read', id: noticeId }));
    expect(response.status).toBe(200);
    expect(backend.rpc).toHaveBeenCalledWith('mark_notification_read', {
      notification_id: noticeId,
    });
  });
  it('preserves the inbox cutoff for batch acknowledgments', async () => {
    backend.rpc.mockResolvedValue({ data: { updatedCount: 2, unreadCount: 1 }, error: null });
    expect((await POST(request('POST', { action: 'read_all', cutoff: timestamp }))).status).toBe(
      200,
    );
    expect(backend.rpc).toHaveBeenCalledWith('mark_all_notifications_read', { cutoff: timestamp });
  });
  it('does not expose database details when a foreign notification is rejected', async () => {
    backend.rpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'private internal detail' },
    });
    const response = await POST(request('POST', { action: 'read', id: noticeId }));
    expect(response.status).toBe(403);
    expect(JSON.stringify(await response.json())).not.toContain('private internal detail');
  });
});
