export type DiscoveryFilters = {
  city: string;
  q: string;
  connector: string;
  vehicle: string;
  speed: string;
  maxPrice: number;
  available: boolean;
  view: string;
};
/** Matches the largest accepted fixed-slot price; the default includes every valid listing. */
export const maximumListingPrice = 1_000_000;
export const discoveryDefaults: DiscoveryFilters = {
  city: 'Mumbai',
  q: '',
  connector: '',
  vehicle: '',
  speed: '',
  maxPrice: maximumListingPrice,
  available: false,
  view: 'split',
};
const option = (value: string | null, values: string[], fallback = '') =>
  value && values.includes(value) ? value : fallback;
export function readDiscoveryQuery(params: URLSearchParams, mapOnly = false): DiscoveryFilters {
  const price = Number(params.get('price') || maximumListingPrice);
  return {
    city: option(
      params.get('city'),
      ['All cities', 'Mumbai', 'Pune', 'Bengaluru', 'Delhi'],
      'Mumbai',
    ),
    q: (params.get('q') || '').slice(0, 100),
    connector: option(params.get('connector'), ['Type 2', 'CCS2', 'LECCS']),
    vehicle: option(params.get('vehicle'), ['car', 'two-wheeler']),
    speed: option(params.get('speed'), ['ac', 'fast']),
    maxPrice: Number.isFinite(price)
      ? Math.max(100, Math.min(maximumListingPrice, Math.round(price)))
      : maximumListingPrice,
    available: params.get('available') === '1',
    view: option(params.get('view'), ['split', 'list', 'map'], mapOnly ? 'map' : 'split'),
  };
}
export function writeDiscoveryQuery(filters: DiscoveryFilters) {
  const params = new URLSearchParams();
  if (filters.city !== 'Mumbai') params.set('city', filters.city);
  for (const key of ['q', 'connector', 'vehicle', 'speed'] as const)
    if (filters[key]) params.set(key, filters[key]);
  if (filters.maxPrice !== maximumListingPrice) params.set('price', String(filters.maxPrice));
  if (filters.available) params.set('available', '1');
  if (filters.view !== 'split') params.set('view', filters.view);
  return params.toString();
}
