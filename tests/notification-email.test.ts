import { describe, it, expect, vi } from 'vitest';
import { renderNotificationEmail } from '../src/lib/notification-email';
const notice = {
  title: 'Application update',
  body: 'Your application has been reviewed.',
  href: '/host',
};
describe('future transactional notification emails', () => {
  it('prepares a same-origin account update without sending mail or making requests', () => {
    const fetch = vi.spyOn(globalThis, 'fetch');
    try {
      const email = renderNotificationEmail(notice, 'https://voltnest.example');
      expect(email.subject).toBe('Application update');
      expect(email.text).toContain('https://voltnest.example/host');
      expect(email.html).toContain('not a marketing message');
      expect(fetch).not.toHaveBeenCalled();
    } finally {
      fetch.mockRestore();
    }
  });
  it('escapes user-visible strings and prevents subject header injection', () => {
    const email = renderNotificationEmail(
      {
        ...notice,
        title: 'Update\r\nBcc: injected@example.invalid',
        body: '<img src=x onerror="alert(1)"> & details',
      },
      'https://voltnest.example',
    );
    expect(email.subject).not.toMatch(/[\r\n]/);
    expect(email.html).not.toContain('<img');
    expect(email.html).toContain('&lt;img');
    expect(email.html).toContain('&amp;');
  });
  it('rejects external, malformed and non-account targets', () => {
    for (const href of [
      'https://evil.example',
      '//evil.example',
      '/\\evil.example',
      '/api/action',
      '/auth/callback?code=untrusted',
    ])
      expect(() =>
        renderNotificationEmail({ ...notice, href }, 'https://voltnest.example'),
      ).toThrow();
    for (const origin of [
      'http://voltnest.example',
      'https://name:password@voltnest.example',
      'https://voltnest.example/path',
      'https://voltnest.example/',
    ])
      expect(() => renderNotificationEmail(notice, origin)).toThrow();
  });
});
