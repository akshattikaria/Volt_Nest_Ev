import NextLink from 'next/link';
import type { ComponentPropsWithRef } from 'react';

const privateOrFormPath =
  /^\/(account|admin|auth|login|register|forgot-password|dashboard|host|bookings|transactions|notifications|waitlist)(\/|$)/;

export function requiresDocumentNavigation(href: string) {
  // Absolute/external links already require document navigation. Application links
  // use root-relative paths; parse queries and fragments without confusing them for paths.
  if (!href.startsWith('/') || href.startsWith('//')) return true;
  try {
    const target = new URL(href, 'https://voltnest.invalid');
    return (
      target.origin !== 'https://voltnest.invalid' ||
      privateOrFormPath.test(decodeURIComponent(target.pathname)) ||
      /^\/chargers\/[^/]+\/book(\/|$)/.test(decodeURIComponent(target.pathname))
    );
  } catch {
    return true;
  }
}

/** A new document discards any advertising code before a personal-data form opens. */
export function SiteLink({
  href,
  ...props
}: Omit<ComponentPropsWithRef<'a'>, 'href'> & { href: string }) {
  return requiresDocumentNavigation(href) ? (
    <a href={href} {...props} />
  ) : (
    <NextLink href={href} {...props} />
  );
}
