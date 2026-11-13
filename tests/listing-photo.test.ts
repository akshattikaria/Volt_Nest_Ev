import { describe, expect, it } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ListingPhoto } from '../src/components/listing-photo';
import { ChargerCard } from '../src/components/discovery';
import { demoListings } from '../src/lib/fixtures';
import { prelaunchActions } from '../src/lib/prelaunch';
import { readFileSync } from 'node:fs';
describe('truthful production photography', () => {
  it('uses the neutral state in a real-mode charger card when signing leaves a legacy illustration', () => {
    const html = renderToStaticMarkup(
      createElement(ChargerCard, { listing: demoListings[0], demo: false }),
    );
    expect(html).toContain('Photo unavailable');
    expect(html).not.toContain('src="/images/courtyard.svg"');
    expect(html).not.toContain('Host-provided image');
  });

  it('renders a neutral unavailable state instead of branding a fictional illustration as a host photo', () => {
    const html = renderToStaticMarkup(
      createElement(ListingPhoto, {
        src: '/images/courtyard.svg',
        name: 'Real host application',
        demo: false,
      }),
    );
    expect(html).toContain('Photo unavailable');
    expect(html).not.toContain('<img');
    expect(html).not.toContain('Host-provided image');
    expect(html).not.toContain('/images/courtyard.svg');
  });
  it('keeps fictional illustrations explicit in the development simulator', () => {
    const html = renderToStaticMarkup(
      createElement(ListingPhoto, {
        src: '/images/courtyard.svg',
        name: 'Fictional courtyard',
        demo: true,
      }),
    );
    expect(html).toContain('Demo illustration');
    expect(html).toContain('<img');
  });
  it('labels genuine configured host photos without implying physical verification', () => {
    const html = renderToStaticMarkup(
      createElement(ListingPhoto, {
        src: 'https://storage.example/approved.webp',
        name: 'Approved application',
        demo: false,
        detail: true,
      }),
    );
    expect(html).toContain('Host-provided image');
    expect(html).toContain('Not physically verified');
  });
});
describe('privacy review interface contract', () => {
  it('uses the same public action name in the UI allowlist and SQL function', () => {
    expect(prelaunchActions.has('review_privacy_request')).toBe(true);
    expect(prelaunchActions.has('resolve_privacy_request')).toBe(false);
    const sql = readFileSync(
      new URL('../supabase/migrations/202610290001_prelaunch.sql', import.meta.url),
      'utf8',
    );
    expect(sql).toContain("action_name='review_privacy_request'");
  });
});
