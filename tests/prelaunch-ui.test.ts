import { describe, expect, it, vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Snapshot } from '../src/lib/domain';
import type { HostApplication } from '../src/lib/prelaunch';
import { Dashboard, Admin } from '../src/components/dashboard';
import { ListingForm } from '../src/components/listing-form';

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
}));

const application: HostApplication = {
  id: '11111111-1111-4111-a111-111111111111',
  ownerId: '22222222-2222-4222-a222-222222222222',
  status: 'changes_requested',
  details: { name: 'A neighbourhood charging space', city: 'Pune' },
  reviewReason: 'Please add a clear photograph of the connector label.',
  revision: 2,
  submissionVersion: 1,
  createdAt: '2026-10-29T06:00:00Z',
  updatedAt: '2026-10-29T06:00:00Z',
};
function snapshot(): Snapshot {
  return {
    listings: [],
    bookings: [],
    payments: [],
    ledger: [],
    history: [],
    waitlist: [],
    user: {
      id: application.ownerId,
      name: 'A host',
      email: 'host@example.invalid',
      role: 'driver',
    },
    mode: 'supabase',
    prelaunch: {
      profile: {
        name: 'A host',
        email: 'host@example.invalid',
        city: 'Pune',
        interest: 'both',
        vehicle: 'car',
      },
      savedIds: [],
      applications: [application],
      reviews: [],
      privacyRequests: [],
      waitlist: [],
      pagination: { page: 1, pageSize: 20, total: 1 },
    },
  };
}

describe('production workspace boundaries', () => {
  it('shows durable driver preferences without demo personas or financial simulation', () => {
    const html = renderToStaticMarkup(createElement(Dashboard, { snapshot: snapshot() }));
    expect(html).toContain('Your charging preferences');
    expect(html).toContain('Pune');
    expect(html).toContain('Saved for later');
    expect(html).toContain('paid directly to hosts');
    expect(html).not.toContain('Switch demo role');
    expect(html).not.toContain('Gross simulated payments');
    expect(html).not.toContain('Upcoming reservations');
  });
  it('shows application progress, requested changes and the correct application route', () => {
    const html = renderToStaticMarkup(
      createElement(Dashboard, { snapshot: snapshot(), kind: 'host' }),
    );
    expect(html).toContain('Changes requested');
    expect(html).toContain(application.reviewReason);
    expect(html).toContain(`/host/listings/${application.id}/edit`);
    expect(html).toContain('Revise application');
    expect(html).not.toContain('Estimated host earnings');
    expect(html).not.toContain('Estimated platform commission');
  });
  it('keeps real administrative review separate from demo transaction activity', () => {
    const s = snapshot();
    s.user!.role = 'admin';
    const html = renderToStaticMarkup(createElement(Admin, { snapshot: s }));
    expect(html).toContain('Application review');
    expect(html).toContain('Application status');
    expect(html).toContain('/account/security');
    expect(html).not.toContain('Simulated payment activity');
    expect(html).not.toContain('Cancellations &amp; refunds');
  });
  it('preserves the development demo workspace controls', () => {
    const s = snapshot();
    s.mode = 'demo';
    const html = renderToStaticMarkup(createElement(Dashboard, { snapshot: s }));
    expect(html).toContain('Switch demo role');
    expect(html).toContain('Gross simulated payments');
  });
});

describe('host application lifecycle forms', () => {
  it('allows an incomplete draft without inserting a fictional photo', () => {
    const html = renderToStaticMarkup(createElement(ListingForm, { mode: 'supabase' }));
    expect(html).toContain('Save draft');
    expect(html).toContain('Submit application');
    expect(html).toContain('Drafts may be incomplete');
    expect(html).toContain('Monday opening time');
    expect(html).not.toContain('/images/courtyard.svg');
    expect(html).not.toContain('demo uses a sample illustration');
  });
  it('makes a submitted application read only while keeping review feedback visible', () => {
    const html = renderToStaticMarkup(
      createElement(ListingForm, {
        mode: 'supabase',
        application: { ...application, status: 'submitted' },
      }),
    );
    expect(html).toContain('in the review queue');
    expect(html).toContain('<fieldset disabled');
    expect(html).toContain(application.reviewReason);
    expect(html).not.toContain('>Save draft<');
    expect(html).not.toContain('>Submit application<');
  });
});
