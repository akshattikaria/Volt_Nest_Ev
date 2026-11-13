/** Preparation only: no SMTP client, network request or delivery is performed here. */
export type NotificationEmail = { subject: string; text: string; html: string };
type NotificationMessage = { title: string; body: string; href: string };
const escapeHtml = (value: string) =>
  value.replace(
    /[&<>"']/g,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!,
  );
export function renderNotificationEmail(
  notification: NotificationMessage,
  siteOrigin: string,
): NotificationEmail {
  const origin = new URL(siteOrigin);
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(origin.hostname);
  if (
    (origin.protocol !== 'https:' && !(local && origin.protocol === 'http:')) ||
    origin.origin !== siteOrigin ||
    origin.username ||
    origin.password
  )
    throw new Error('Use the configured HTTPS site origin');
  if (
    !notification.href.startsWith('/') ||
    notification.href.startsWith('//') ||
    /[\\\r\n]/.test(notification.href)
  )
    throw new Error('Notification links must stay inside VoltNest');
  const link = new URL(notification.href, origin);
  if (
    link.origin !== origin.origin ||
    !/^\/(notifications|admin|account|host)(\/|$)/.test(link.pathname)
  )
    throw new Error('Notification link is not an account destination');
  const subject = notification.title.replace(/[\r\n]+/g, ' ').slice(0, 160);
  const text = `${subject}\n\n${notification.body}\n\nOpen VoltNest: ${link.href}\n\nThis is an account update, not a marketing message.`;
  return {
    subject,
    text,
    html: `<h1>${escapeHtml(subject)}</h1><p>${escapeHtml(notification.body)}</p><p><a href="${escapeHtml(link.href)}">Open VoltNest</a></p><p>This is an account update, not a marketing message.</p>`,
  };
}
