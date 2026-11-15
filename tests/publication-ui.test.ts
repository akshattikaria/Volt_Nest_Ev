import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { PublicationControls } from '../src/components/publication-controls';
import { Dashboard } from '../src/components/dashboard';
import { ListingForm } from '../src/components/listing-form';
import type { Snapshot } from '../src/lib/domain';
import {
  moderatePublicationSchema,
  setPublicationSchema,
  type HostApplication,
} from '../src/lib/prelaunch';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

const application: HostApplication = {
  id: '11111111-1111-4111-a111-111111111111',
  ownerId: '22222222-2222-4222-a222-222222222222',
  listingId: '33333333-3333-4333-a333-333333333333',
  status: 'approved',
  details: { name: 'Owner-controlled charging space', city: 'Pune' },
  reviewReason: 'Application reviewed for prelaunch publication.',
  revision: 1,
  submissionVersion: 1,
  createdAt: '2026-11-11T06:00:00Z',
  updatedAt: '2026-11-11T06:00:00Z',
  publication: {
    hostPaused: false,
    adminSuspended: false,
    publicVisible: true,
    moderationReason: '',
    version: 1,
    updatedAt: '2026-11-11T06:00:00Z',
  },
};
function render(value: HostApplication, administrator = false) {
  return renderToStaticMarkup(
    createElement(PublicationControls, { application: value, administrator }),
  );
}
function buttonDisabled(html: string, label: string) {
  const attributes = html.match(new RegExp(`<button([^>]*)>${label}</button>`))?.[1];
  expect(attributes, `Missing action: ${label}`).toBeDefined();
  return /\sdisabled(?:=|\s|$)/.test(attributes!);
}
function changedPublication(values: Partial<NonNullable<HostApplication['publication']>>) {
  return { ...application, publication: { ...application.publication!, ...values } };
}

describe('publication controls respect review and moderation boundaries', () => {
  it('lets an approved host pause publication without offering moderation powers', () => {
    const html = render(application);
    expect(html).toContain('Visible in Explore');
    expect(html).toContain('Pause listing');
    expect(html).toContain('Saved bookmarks may become unavailable');
    expect(html).not.toContain('Suspend listing');
    expect(html).not.toContain('Listing moderation reason');
  });
  it('fails closed when approval exists but publication metadata is missing or malformed', () => {
    for (const value of [
      { ...application, publication: undefined },
      changedPublication({ version: 0 }),
      changedPublication({ version: 2147483648 }),
      changedPublication({ updatedAt: 'not a timestamp' }),
    ]) {
      const html = render(value);
      expect(html).toContain('Publication status could not be loaded');
      expect(html).toContain('Refresh listing status');
      expect(html).not.toContain('Visible in Explore');
      expect(html).not.toContain('Pause listing');
      expect(html).not.toContain('Resume listing');
    }
  });
  it('allows a paused, approved host to resume when no administrator restriction exists', () => {
    const html = render(changedPublication({ hostPaused: true, publicVisible: false }));
    expect(html).toContain('Hidden from Explore');
    expect(html).toContain('Host paused');
    expect(buttonDisabled(html, 'Resume listing')).toBe(false);
    expect(html).toContain('Reservations and charging payments remain closed');
  });
  it('keeps resume disabled during administrator suspension and shows the private owner feedback', () => {
    const html = render(
      changedPublication({
        hostPaused: true,
        adminSuspended: true,
        publicVisible: false,
        moderationReason: 'Please resolve the reported facility-access issue.',
      }),
    );
    expect(html).toContain('Administrator suspended');
    expect(html).toContain('Please resolve the reported facility-access issue.');
    expect(html).toContain('only an administrator can lift the suspension');
    expect(buttonDisabled(html, 'Resume listing')).toBe(true);
    expect(html).not.toContain('Reinstate listing');
  });
  it('does not claim publication or allow resume while an existing listing is under review', () => {
    const html = render({
      ...changedPublication({ hostPaused: true }),
      status: 'submitted',
    });
    expect(html).toContain('Hidden from Explore');
    expect(html).toContain('Application needs approval');
    expect(html).not.toContain('Visible in Explore');
    expect(buttonDisabled(html, 'Resume listing')).toBe(true);
  });
  it('offers administrator moderation separately from application review, with a required reason', () => {
    const html = render({ ...application, status: 'draft' }, true);
    expect(html).toContain('Listing moderation reason');
    expect(html).toContain('Reinstating it preserves any host pause');
    expect(buttonDisabled(html, 'Suspend listing')).toBe(true);
    const suspended = render(
      changedPublication({ adminSuspended: true, publicVisible: false }),
      true,
    );
    expect(buttonDisabled(suspended, 'Reinstate listing')).toBe(true);
    expect(suspended).toContain(
      'Host pauses and application approval requirements will still apply',
    );
  });
  it('keeps suspended applications editable while explaining that editing cannot clear suspension', () => {
    const html = renderToStaticMarkup(
      createElement(ListingForm, {
        mode: 'supabase',
        application: changedPublication({ adminSuspended: true, publicVisible: false }),
      }),
    );
    expect(html).toContain('Save draft');
    expect(html).toContain('only an administrator can lift the suspension');
    expect(html).not.toContain('<fieldset disabled');
  });
  it('shows a generic unavailable-saved notice without retaining hidden charger details', () => {
    const snapshot = {
      listings: [],
      bookings: [],
      payments: [],
      ledger: [],
      history: [],
      waitlist: [],
      user: { id: application.ownerId, role: 'driver', name: 'Driver', email: 'd@example.invalid' },
      mode: 'supabase',
      prelaunch: {
        profile: null,
        savedIds: [application.listingId!],
        applications: [],
        reviews: [],
        privacyRequests: [],
        waitlist: [],
        pagination: { page: 1, pageSize: 20, total: 0 },
      },
    } as Snapshot;
    const html = renderToStaticMarkup(createElement(Dashboard, { snapshot }));
    expect(html).toContain('Some saved spaces are currently unavailable');
    expect(html).toContain('Remove unavailable saves');
    expect(html).toContain('Bookmarks for spaces still visible in Explore will be kept');
    expect(html).not.toContain(application.details.name);
    expect(html).not.toContain(`/chargers/${application.listingId}`);
  });
});

describe('publication request validation', () => {
  it('rejects privilege fields or missing concurrency versions in owner requests', () => {
    expect(
      setPublicationSchema.safeParse({
        id: application.id,
        paused: false,
        expectedVersion: 1,
        adminSuspended: false,
      }).success,
    ).toBe(false);
    for (const value of [undefined, 0, -1, 1.5, 2147483648, Number.MAX_SAFE_INTEGER + 1])
      expect(
        setPublicationSchema.safeParse({ id: application.id, paused: true, expectedVersion: value })
          .success,
      ).toBe(false);
    for (const value of ['true', null, undefined])
      expect(
        setPublicationSchema.safeParse({ id: application.id, paused: value, expectedVersion: 1 })
          .success,
      ).toBe(false);
    expect(
      setPublicationSchema.safeParse({ id: 'another-host', paused: false, expectedVersion: 1 })
        .success,
    ).toBe(false);
    expect(
      setPublicationSchema.parse({ id: application.id, paused: true, expectedVersion: 1 }).paused,
    ).toBe(true);
  });
  it('requires a bounded, meaningful moderation note for both suspension and reinstatement', () => {
    for (const suspended of [true, false]) {
      for (const reason of ['', '          ', 'too short', 'x'.repeat(1501)])
        expect(
          moderatePublicationSchema.safeParse({
            id: application.id,
            suspended,
            reason,
            expectedVersion: 1,
          }).success,
        ).toBe(false);
      expect(
        moderatePublicationSchema.parse({
          id: application.id,
          suspended,
          reason: '  Reviewed the facility access conditions.  ',
          expectedVersion: 1,
        }).reason,
      ).toBe('Reviewed the facility access conditions.');
    }
    for (const suspended of ['false', null])
      expect(
        moderatePublicationSchema.safeParse({
          id: application.id,
          suspended,
          reason: 'Reviewed the facility access conditions.',
          expectedVersion: 1,
        }).success,
      ).toBe(false);
  });
});
