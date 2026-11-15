import { describe, expect, it } from 'vitest';
import {
  discoveryDefaults,
  maximumListingPrice,
  readDiscoveryQuery,
  writeDiscoveryQuery,
} from '../src/lib/discovery-query';
import { filterListings, listingSchema } from '../src/lib/domain';
import { demoListings } from '../src/lib/fixtures';

describe('shareable discovery filters', () => {
  it('restores a bookmarked city, connector, vehicle and map selection', () => {
    const filters = readDiscoveryQuery(
      new URLSearchParams(
        'city=Pune&connector=CCS2&vehicle=car&speed=fast&price=23000&available=1&view=map&q=park',
      ),
    );
    expect(filters).toEqual({
      city: 'Pune',
      connector: 'CCS2',
      vehicle: 'car',
      speed: 'fast',
      maxPrice: 23000,
      available: true,
      view: 'map',
      q: 'park',
    });
    expect(readDiscoveryQuery(new URLSearchParams(writeDiscoveryQuery(filters)))).toEqual(filters);
  });
  it('rejects unsupported categories and bounds price and query length', () => {
    const invalid = readDiscoveryQuery(
      new URLSearchParams({
        city: 'Atlantis',
        connector: 'household-socket',
        vehicle: 'boat',
        speed: 'instant',
        price: 'NaN',
        q: 'x'.repeat(500),
        view: 'unsafe',
      }),
    );
    expect(invalid).toMatchObject({
      city: 'Mumbai',
      connector: '',
      vehicle: '',
      speed: '',
      maxPrice: maximumListingPrice,
      view: 'split',
    });
    expect(invalid.q).toHaveLength(100);
    expect(readDiscoveryQuery(new URLSearchParams('price=-50')).maxPrice).toBe(100);
    expect(readDiscoveryQuery(new URLSearchParams('price=999999999')).maxPrice).toBe(
      maximumListingPrice,
    );
  });
  it('includes every accepted host price by default and preserves a higher shared limit', () => {
    const listings = [80000, maximumListingPrice].map((price, index) => ({
      ...demoListings[0],
      id: `expensive-${index}`,
      price,
    }));
    for (const listing of listings)
      expect(listingSchema.safeParse({ ...listing, authorized: true }).success).toBe(true);
    const defaults = readDiscoveryQuery(new URLSearchParams('city=All+cities'));
    expect(filterListings(listings, defaults)).toHaveLength(2);
    const filtered = readDiscoveryQuery(new URLSearchParams('city=All+cities&price=80000'));
    expect(filterListings(listings, filtered).map((listing) => listing.price)).toEqual([80000]);
    expect(readDiscoveryQuery(new URLSearchParams(writeDiscoveryQuery(filtered)))).toEqual(
      filtered,
    );
  });
  it('keeps clean default links and preserves a dedicated map view', () => {
    expect(writeDiscoveryQuery(discoveryDefaults)).toBe('');
    expect(readDiscoveryQuery(new URLSearchParams(), true).view).toBe('map');
    expect(readDiscoveryQuery(new URLSearchParams('view=list'), true).view).toBe('list');
  });
});
