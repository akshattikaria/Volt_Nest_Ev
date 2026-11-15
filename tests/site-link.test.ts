import { describe, expect, it } from 'vitest';
import { requiresDocumentNavigation } from '../src/components/site-link';

describe('advertising document boundary', () => {
  it.each([
    '/waitlist',
    '/waitlist?interest=host',
    '/account',
    '/account/security',
    '/admin',
    '/login',
    '/register',
    '/forgot-password',
    '/host/listings/new',
    '/dashboard',
    '/bookings/123/checkout',
    '/chargers/123/book',
    '/transactions/123',
    '/notifications',
    '/auth/callback',
    '/%61ccount',
    '//another.example/waitlist',
    'https://another.example',
    '/%broken',
  ])('uses a fresh document for %s', (href) => {
    expect(requiresDocumentNavigation(href)).toBe(true);
  });
  it.each([
    '/',
    '/explore',
    '/map?city=Pune',
    '/guides',
    '/guides/connector-basics',
    '/chargers/example',
    '/privacy',
  ])('keeps ordinary public content navigation for %s', (href) => {
    expect(requiresDocumentNavigation(href)).toBe(false);
  });
});
