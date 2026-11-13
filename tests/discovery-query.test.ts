import { describe, expect, it } from 'vitest';
import {
  discoveryDefaults,
  readDiscoveryQuery,
  writeDiscoveryQuery,
} from '../src/lib/discovery-query';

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
      maxPrice: 60000,
      view: 'split',
    });
    expect(invalid.q).toHaveLength(100);
    expect(readDiscoveryQuery(new URLSearchParams('price=-50')).maxPrice).toBe(5000);
    expect(readDiscoveryQuery(new URLSearchParams('price=999999')).maxPrice).toBe(60000);
  });
  it('keeps clean default links and preserves a dedicated map view', () => {
    expect(writeDiscoveryQuery(discoveryDefaults)).toBe('');
    expect(readDiscoveryQuery(new URLSearchParams(), true).view).toBe('map');
    expect(readDiscoveryQuery(new URLSearchParams('view=list'), true).view).toBe('list');
  });
});
