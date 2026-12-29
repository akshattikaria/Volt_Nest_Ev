'use client';
import { useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import { SiteLink as Link } from './site-link';
import { ListingPhoto } from './listing-photo';
import {
  ArrowRight,
  ArrowUpRight,
  Car,
  Check,
  Clock,
  Heart,
  Leaf,
  LocateFixed,
  MapPin,
  Search,
  SlidersHorizontal,
  Users,
  Zap,
} from 'lucide-react';
import { Listing, User, filterListings, money } from '@/lib/domain';
import {
  maximumListingPrice,
  readDiscoveryQuery,
  writeDiscoveryQuery,
} from '@/lib/discovery-query';
import { api } from './actions';
import { Button } from './ui/button';
const Map = dynamic(() => import('./map'), {
  ssr: false,
  loading: () => (
    <div className="skeleton h-full min-h-[480px] rounded-2xl" role="status">
      {' '}
      <span className="sr-only">Loading map</span>
    </div>
  ),
});
export function Discovery({
  listings,
  mapOnly = false,
  demo = true,
  user = null,
  savedIds = [],
  serverSearch = false,
}: {
  user?: User | null;
  savedIds?: string[];
  serverSearch?: boolean;
  listings: Listing[];
  mapOnly?: boolean;
  demo?: boolean;
}) {
  const [city, setCity] = useState('Mumbai'),
    [q, setQ] = useState(''),
    [connector, setConnector] = useState(''),
    [vehicle, setVehicle] = useState(''),
    [speed, setSpeed] = useState(''),
    [maxPrice, setMaxPrice] = useState(maximumListingPrice),
    [available, setAvailable] = useState(false),
    [filters, setFilters] = useState(false),
    [view, setView] = useState(mapOnly ? 'map' : 'split'),
    [locationMessage, setLocationMessage] = useState(''),
    [ready, setReady] = useState(false),
    [pagination, setPagination] = useState({ key: '', page: 1 }),
    [remote, setRemote] = useState<{ key: string; listings: Listing[]; total: number } | null>(
      null,
    ),
    [failure, setFailure] = useState<{ key: string; message: string } | null>(null),
    [retry, setRetry] = useState(0);
  const filterKey = writeDiscoveryQuery({
    city,
    q,
    connector,
    vehicle,
    speed,
    maxPrice,
    available,
    view,
  });
  const filtered = useMemo(
    () => filterListings(listings, { city, q, connector, vehicle, speed, maxPrice, available }),
    [listings, city, q, connector, vehicle, speed, maxPrice, available],
  );
  const requestedPage = pagination.key === filterKey ? pagination.page : 1;
  // Local results already have a known total. Shared URLs and deleted listings
  // must never leave the list on a page that no longer exists.
  const page = serverSearch
    ? requestedPage
    : Math.min(requestedPage, Math.max(1, Math.ceil(filtered.length / 12)));
  const requestKey = `${filterKey}|${page}`;
  const loading = serverSearch && ready && remote?.key !== requestKey;
  const loadError = failure?.key === requestKey ? failure.message : '';
  function setPage(value: number) {
    setPagination({ key: filterKey, page: value });
  }
  useEffect(() => {
    if (!serverSearch || !ready) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setFailure(null);
      const f = readDiscoveryQuery(new URLSearchParams(filterKey));
      const query = new URLSearchParams({
        city: f.city,
        q: f.q,
        connector: f.connector,
        vehicle: f.vehicle,
        speed: f.speed,
        maxPrice: String(f.maxPrice),
        available: String(f.available),
        page: String(page),
        pageSize: '12',
      });
      try {
        const response = await fetch(`/api/listings?${query}`, { signal: controller.signal });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Charging spaces could not be loaded');
        if (controller.signal.aborted) return;
        const total = result.pagination?.total;
        if (!Number.isSafeInteger(total) || total < 0 || !Array.isArray(result.listings))
          throw new Error('Charging spaces could not be loaded. Please try again.');
        const lastPage = Math.max(1, Math.ceil(total / 12));
        if (page > lastPage) {
          // The server's current count is authoritative. Fetch the valid page
          // rather than displaying an empty stale page as if it had results.
          setPagination({ key: filterKey, page: lastPage });
          return;
        }
        setRemote({ key: requestKey, listings: result.listings, total });
      } catch (error) {
        if (controller.signal.aborted) return;
        setFailure({
          key: requestKey,
          message: error instanceof Error ? error.message : 'Charging spaces could not be loaded',
        });
        setRemote({ key: requestKey, listings: [], total: 0 });
      }
    }, 150);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [serverSearch, ready, filterKey, page, requestKey, retry]);
  useEffect(() => {
    function restore() {
      const f = readDiscoveryQuery(new URLSearchParams(window.location.search), mapOnly);
      setCity(f.city);
      setQ(f.q);
      setConnector(f.connector);
      setVehicle(f.vehicle);
      setSpeed(f.speed);
      setMaxPrice(f.maxPrice);
      setAvailable(f.available);
      setView(f.view);
      setFilters(
        Boolean(f.connector || f.speed || f.available || f.maxPrice !== maximumListingPrice),
      );
      const requestedPage = Number(new URLSearchParams(window.location.search).get('page') || 1);
      setPagination({
        key: writeDiscoveryQuery(f),
        page: Number.isInteger(requestedPage) ? Math.max(1, Math.min(10000, requestedPage)) : 1,
      });
      setReady(true);
    }
    restore();
    window.addEventListener('popstate', restore);
    return () => window.removeEventListener('popstate', restore);
  }, [mapOnly]);
  useEffect(() => {
    if (!ready) return;
    const query = new URLSearchParams(filterKey);
    if (page > 1) query.set('page', String(page));
    const encoded = query.toString();
    const url = `${window.location.pathname}${encoded ? `?${encoded}` : ''}${window.location.hash}`;
    // Next.js observes native history writes as router updates. An unchanged
    // startup URL must not restore this page over an in-flight link navigation.
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (url !== current) window.history.replaceState(null, '', url);
  }, [filterKey, page, requestedPage, ready]);
  const total = serverSearch ? (remote?.key === requestKey ? remote.total : 0) : filtered.length;
  const visibleListings = serverSearch
    ? remote?.key === requestKey
      ? remote.listings
      : []
    : filtered.slice((page - 1) * 12, page * 12);
  const mapListings = serverSearch ? visibleListings : filtered;
  function locate() {
    if (!navigator.geolocation) {
      setLocationMessage('Location is unavailable. Choose your city instead.');
      return;
    }
    setLocationMessage('Finding your nearest supported city…');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const centers = [
          ['Mumbai', 19.07, 72.87],
          ['Pune', 18.52, 73.85],
          ['Bengaluru', 12.97, 77.59],
          ['Delhi', 28.61, 77.21],
        ] as const;
        const near = [...centers].sort(
          (a, b) =>
            Math.hypot(a[1] - pos.coords.latitude, a[2] - pos.coords.longitude) -
            Math.hypot(b[1] - pos.coords.latitude, b[2] - pos.coords.longitude),
        )[0];
        setCity(near[0]);
        setLocationMessage(
          `Showing ${near[0]}, the nearest ${demo ? 'fictional demo' : 'supported'} city. Your coordinates are not stored.`,
        );
      },
      () => setLocationMessage('Location permission unavailable. You can choose a city manually.'),
    );
  }
  return (
    <>
      <section className="border-b border-[#dce5d5] bg-[#edf2e7]">
        <div className="relative mx-auto max-w-[1400px] overflow-hidden px-5 pb-8 pt-10 md:px-11 md:pt-12">
          <div className="pointer-events-none absolute -right-20 -top-40 h-96 w-96 rounded-full border-[55px] border-[#dce8d0]/55" />
          <div className="relative grid items-end gap-6 lg:grid-cols-[1fr_350px]">
            <div>
              <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-[#cddbc3] bg-[#f6f9ef] px-3 py-1.5 text-[10px] font-semibold tracking-[.06em] text-teal-800">
                <Leaf size={12} /> EV CHARGING MARKETPLACE DEMO
              </div>
              <h1 className="text-[37px] font-semibold leading-[1.13] tracking-[-1.8px] md:text-[48px]">
                Your next charge.
                <br />
                <span className="text-teal-700">
                  {demo ? 'Closer than you think.' : 'Built around your neighbourhood.'}
                </span>
              </h1>
              <p className="mt-4 max-w-lg text-[13px] leading-6 text-[#64715e]">
                Explore VoltNest, a full-stack EV charging marketplace portfolio project.
                <br className="hidden md:block" />{' '}
                {demo
                  ? 'Try fictional bookings, simulated payments and the driver-to-host journey.'
                  : serverSearch
                    ? 'Explore account, saved-charger and host application workflows.'
                    : 'Browse the product design and charging guides in this read-only preview.'}
              </p>
              <Link
                href={demo ? '/login?next=/chargers/nest-bandra' : '/how-it-works'}
                className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-900 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-800"
              >
                {demo ? 'Start the driver demo' : 'Explore the project'}
                <ArrowUpRight size={16} />
              </Link>
              {demo && (
                <Link
                  href="/how-it-works"
                  className="mt-4 block w-fit text-sm text-teal-800 sm:ml-4 sm:mt-0 sm:inline-block underline underline-offset-4"
                >
                  Driver-to-host walkthrough
                </Link>
              )}
            </div>
            <div className="hidden pb-1 lg:block">
              <div className="flex -space-x-2">
                {['EV', 'AC', 'DC'].map((v, i) => (
                  <span
                    key={v}
                    className={`flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-[#edf2e7] text-xs font-bold ${['bg-[#dac8ae]', 'bg-[#c8d5bd]', 'bg-[#cbd9dc]', 'bg-[#e4cdbd]'][i]}`}
                  >
                    {v}
                  </span>
                ))}
                <span className="!ml-3 flex items-center gap-1 text-teal-800">
                  <Users size={15} />
                  <span className="text-xs font-semibold">Driver & host workflows</span>
                </span>
              </div>
              <p className="mt-3 text-xs leading-5 text-[#6e7966]">
                Choose a role. Reserve a slot.
                <br />
                Follow a simulated session through to its receipt.
              </p>
            </div>
          </div>
          <div className="relative mt-8 flex flex-wrap items-center gap-3 rounded-2xl border border-[#dce3d4] bg-white p-2.5 shadow-[0_5px_20px_#28451c05]">
            <div className="flex flex-1 basis-48 items-center gap-3 px-3">
              <MapPin size={19} className="shrink-0 text-teal-700" />
              <div className="w-full">
                <label htmlFor="city" className="!text-[9px] tracking-widest text-stone-400">
                  YOUR CITY
                </label>
                <select
                  id="city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="!min-h-7 !border-0 !p-0 !font-semibold"
                >
                  {['All cities', 'Mumbai', 'Pune', 'Bengaluru', 'Delhi'].map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
            </div>
            <div className="hidden h-9 w-px bg-stone-200 sm:block" />
            <div className="flex flex-[2] basis-56 items-center gap-3">
              <Search size={18} className="ml-2 shrink-0 text-stone-400" />
              <label className="sr-only" htmlFor="search">
                Search chargers or neighbourhoods
              </label>
              <input
                id="search"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Try a neighbourhood or charging space"
                className="!border-0 !px-0 !text-xs"
              />
            </div>
            <Button variant="ghost" onClick={locate} className="!text-xs">
              <LocateFixed size={16} />
              Near me
            </Button>
            <Button
              onClick={() =>
                document.getElementById('results')?.scrollIntoView({ behavior: 'smooth' })
              }
              className="!px-6"
            >
              Find my charge <ArrowRight size={16} />
            </Button>
          </div>
          {locationMessage && (
            <p role="status" className="mt-3 text-xs text-teal-900">
              {locationMessage}
            </p>
          )}
        </div>
      </section>
      <section className="page !pt-7" id="results">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex gap-2 overflow-auto">
            <button
              onClick={() => setVehicle('')}
              aria-pressed={!vehicle}
              className={`flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-semibold ${!vehicle ? 'border-teal-800 bg-teal-800 text-white' : 'border-stone-200 bg-white'}`}
            >
              <Zap size={14} />
              All chargers
            </button>
            <button
              onClick={() => setVehicle('car')}
              aria-pressed={vehicle === 'car'}
              className={`flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs ${vehicle === 'car' ? 'border-teal-800 bg-teal-800 text-white' : 'border-stone-200 bg-white'}`}
            >
              <Car size={15} />
              Electric cars
            </button>
            <button
              onClick={() => setVehicle('two-wheeler')}
              aria-pressed={vehicle === 'two-wheeler'}
              className={`whitespace-nowrap rounded-full border px-4 py-2.5 text-xs ${vehicle === 'two-wheeler' ? 'border-teal-800 bg-teal-800 text-white' : 'border-stone-200 bg-white'}`}
            >
              Two-wheelers
            </button>
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              className="!min-h-9 !px-3 !py-2 !text-xs"
              onClick={() => setFilters(!filters)}
              aria-expanded={filters}
            >
              <SlidersHorizontal size={14} />
              Filters {filters && <Check size={12} />}
            </Button>
            <label className="sr-only" htmlFor="view">
              Results view
            </label>
            <select
              id="view"
              value={view}
              onChange={(e) => setView(e.target.value)}
              className="!min-h-9 !w-auto !py-2 !text-xs"
            >
              <option value="split">List + map</option>
              <option value="list">List view</option>
              <option value="map">Map view</option>
            </select>
          </div>
        </div>
        {filters && (
          <div className="panel mb-6 grid animate-enter gap-4 p-5 sm:grid-cols-4">
            <label>
              Connector
              <select
                value={connector}
                onChange={(e) => setConnector(e.target.value)}
                className="mt-2"
              >
                <option value="">All connectors</option>
                {['Type 2', 'CCS2', 'LECCS'].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Charging speed
              <select value={speed} onChange={(e) => setSpeed(e.target.value)} className="mt-2">
                <option value="">Any speed</option>
                <option value="ac">Under 25 kW</option>
                <option value="fast">Fast · 25 kW+</option>
              </select>
            </label>
            <label>
              Maximum slot price: {maxPrice === maximumListingPrice ? 'Any price' : money(maxPrice)}
              <input
                aria-label="Maximum slot price"
                type="range"
                min="100"
                max={maximumListingPrice}
                step="100"
                aria-valuetext={maxPrice === maximumListingPrice ? 'Any price' : money(maxPrice)}
                value={maxPrice}
                onChange={(e) => setMaxPrice(Number(e.target.value))}
              />
            </label>
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                checked={available}
                onChange={(e) => setAvailable(e.target.checked)}
              />
              Available listings only
            </label>
          </div>
        )}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-semibold">
            A charging spot for every stop
            <span className="ml-2 text-sm font-normal text-stone-400">
              {loading ? 'Loading' : total} spaces{' '}
              {city === 'All cities' ? 'across India' : `in ${city}`}
            </span>
          </h2>
          <span className="flex items-center gap-1.5 text-[10px] text-stone-500">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            {demo ? 'Fictional demo listings' : 'Host-declared listings · Reservations disabled'}
          </span>
        </div>
        {loadError && (
          <div role="alert" className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-5">
            <p className="mb-3 text-sm text-amber-900">{loadError}</p>
            <Button
              variant="outline"
              onClick={() => {
                setFailure(null);
                setRemote(null);
                setRetry(retry + 1);
              }}
            >
              Try loading again
            </Button>
          </div>
        )}
        {loading && (
          <div role="status" className="mb-5 grid gap-4 sm:grid-cols-2">
            <span className="sr-only">Loading charging spaces</span>
            <div className="skeleton h-52 rounded-xl" />
            <div className="skeleton h-52 rounded-xl" />
          </div>
        )}
        {total > 12 && (
          <nav
            aria-label="Charger results pages"
            className="mt-6 flex items-center justify-center gap-4"
          >
            <Button variant="outline" disabled={page === 1} onClick={() => setPage(page - 1)}>
              Previous
            </Button>
            <span aria-live="polite" className="text-xs muted">
              Page {page} of {Math.ceil(total / 12)}
            </span>
            <Button
              variant="outline"
              disabled={page * 12 >= total}
              onClick={() => setPage(page + 1)}
            >
              Next
            </Button>
          </nav>
        )}
        <div className={`grid gap-6 ${view === 'split' ? 'lg:grid-cols-[1.06fr_1fr]' : ''}`}>
          <div className={view === 'map' ? 'hidden' : ''}>
            <div
              className={`grid gap-4 ${view === 'list' ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2'}`}
            >
              {visibleListings.map((l) => (
                <ChargerCard
                  key={`${l.id}-${savedIds.includes(l.id)}`}
                  listing={l}
                  demo={demo}
                  canSave={!demo && Boolean(user)}
                  saved={savedIds.includes(l.id)}
                />
              ))}
            </div>
            {!loading && !loadError && total === 0 && (
              <div className="panel p-12 text-center">
                <Search className="mx-auto mb-4 text-stone-400" />
                <h3 className="text-lg font-semibold">
                  {!demo && listings.length === 0
                    ? 'No published charging spaces.'
                    : 'No spaces match just yet.'}
                </h3>
                <p className="my-3 text-sm leading-7 muted">
                  {!demo && listings.length === 0
                    ? 'This preview displays approved host submissions when available. The interactive portfolio demo uses fictional chargers in a separate workspace.'
                    : 'Try a different city or a broader filter.'}
                </p>
                {!demo && listings.length === 0 && (
                  <div className="mb-5 flex flex-wrap justify-center gap-3">
                    <Button asChild>
                      <a href="/how-it-works">Explore the project</a>
                    </Button>
                    <Button asChild variant="outline">
                      <a href="/host">Apply to host</a>
                    </Button>
                  </div>
                )}
                <Button
                  variant="outline"
                  onClick={() => {
                    setCity('All cities');
                    setQ('');
                    setConnector('');
                    setVehicle('');
                    setSpeed('');
                    setMaxPrice(maximumListingPrice);
                    setAvailable(false);
                  }}
                >
                  Clear filters
                </Button>
              </div>
            )}
          </div>
          {view !== 'list' && (
            <div
              className={`${view === 'split' ? 'hidden lg:block' : 'block'} relative h-[600px] lg:sticky lg:top-5`}
            >
              <Map listings={mapListings} city={city} demo={demo} />
              {serverSearch && total > 12 && (
                <p className="absolute left-3 top-3 z-[400] rounded-lg bg-white/95 px-3 py-2 text-xs text-teal-950 shadow">
                  Showing approximate locations on page {page}. Use the page controls for more.
                </p>
              )}
            </div>
          )}
        </div>
        <div className="mt-7 grid gap-4 rounded-2xl border border-[#e0e6d7] bg-[#f0f3e8] px-6 py-5 sm:grid-cols-[auto_1fr_auto]">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e1e9d1] text-teal-800">
            <PlugIcon />
          </div>
          <div>
            <h3 className="text-sm font-semibold">Explore the host side of the marketplace.</h3>
            <p className="mt-1 text-xs leading-5 text-stone-500">
              Manage listing details, review requests and complete simulated charging sessions.
            </p>
          </div>
          <Link
            href="/host"
            className="flex items-center gap-2 text-xs font-semibold text-teal-800"
          >
            Become a host <ArrowUpRight size={16} />
          </Link>
        </div>
        <div className="mt-7 flex flex-wrap justify-center gap-x-7 gap-y-3 text-[10px] text-stone-500">
          <span className="flex items-center gap-1.5">
            <Check size={12} className="text-teal-700" />
            Transparent slot pricing
          </span>
          <span className="flex items-center gap-1.5">
            <Clock size={12} className="text-teal-700" />
            {demo ? 'Reserve time that works for you' : 'Reservations disabled in this mode'}
          </span>
          <span className="flex items-center gap-1.5">
            <Leaf size={12} className="text-teal-700" />
            Independent local hosts
          </span>
        </div>
      </section>
    </>
  );
}
function PlugIcon() {
  return <Zap size={22} />;
}
export function ChargerCard({
  listing: l,
  demo = true,
  canSave = false,
  saved = false,
}: {
  listing: Listing;
  demo?: boolean;
  canSave?: boolean;
  saved?: boolean;
}) {
  const [isSaved, setSaved] = useState(saved),
    [saving, setSaving] = useState(false),
    [saveError, setSaveError] = useState('');
  async function toggleSaved() {
    setSaving(true);
    setSaveError('');
    try {
      await api('action', { action: 'toggle_saved', input: { listingId: l.id } });
      setSaved(!isSaved);
      window.dispatchEvent(
        new CustomEvent('voltnest:toast', {
          detail: isSaved ? 'Removed from saved chargers' : 'Charger saved',
        }),
      );
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Could not save charger');
    } finally {
      setSaving(false);
    }
  }
  return (
    <article className="group overflow-hidden rounded-2xl border border-stone-200 bg-white transition-all hover:-translate-y-0.5 hover:shadow-lg">
      <Link
        href={`/chargers/${l.id}`}
        aria-label={`View ${l.name}`}
        className="relative block h-40 overflow-hidden"
      >
        <ListingPhoto src={l.image} name={l.name} demo={demo} />
        <span className="absolute left-3 top-3 rounded-md bg-white/95 px-2 py-1 text-[9px] font-semibold text-teal-900">
          {l.current === 'DC' ? '⚡ DC charging' : '↯ AC charging'}
        </span>
      </Link>
      <div className="p-4">
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-[14px] font-semibold tracking-tight">{l.name}</h3>
          <ArrowUpRight size={16} className="shrink-0 text-stone-400" />
        </div>
        <p className="mt-1.5 flex items-center gap-1 text-[10px] text-stone-500">
          <MapPin size={11} />
          {l.area}, {l.city}
        </p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          <span className="badge">
            <Zap size={10} />
            {l.power} kW
          </span>
          <span className="badge !bg-stone-100 !text-stone-600">{l.connector}</span>
          <span className="badge !bg-stone-100 !text-stone-600">
            {l.vehicles.includes('car') ? 'Car' : 'Two-wheeler'}
          </span>
        </div>
        <div className="mt-4 flex items-end justify-between border-t border-stone-100 pt-3">
          <div>
            <strong className="text-lg font-bold text-teal-900">{money(l.price)}</strong>
            <span className="ml-1 text-[10px] text-stone-400">/ {l.duration / 60} hr slot</span>
          </div>
          <span className="mb-1 flex items-center gap-1 text-[9px] text-teal-700">
            <span
              className={`h-1.5 w-1.5 rounded-full ${l.available ? 'bg-teal-600' : 'bg-amber-500'}`}
            />
            {l.available ? 'Host-declared available' : 'Temporarily paused'}
          </span>
        </div>
        {canSave && (
          <button
            disabled={saving}
            onClick={() => void toggleSaved()}
            aria-pressed={isSaved}
            aria-label={`${isSaved ? 'Unsave' : 'Save'} ${l.name}`}
            className="mt-3 flex min-h-10 items-center gap-2 text-xs font-semibold text-teal-800"
          >
            <Heart size={15} fill={isSaved ? 'currentColor' : 'none'} />
            {isSaved ? 'Saved to your account' : 'Save charger'}
          </button>
        )}
        {saveError && (
          <p role="alert" className="mt-2 text-xs text-red-800">
            {saveError}
          </p>
        )}
      </div>
    </article>
  );
}
