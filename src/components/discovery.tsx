'use client';
import { useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import Image from 'next/image';
import {
  ArrowRight,
  ArrowUpRight,
  Car,
  Check,
  Clock,
  Leaf,
  LocateFixed,
  MapPin,
  Search,
  SlidersHorizontal,
  Users,
  Zap,
} from 'lucide-react';
import { Listing, filterListings, money } from '@/lib/domain';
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
}: {
  listings: Listing[];
  mapOnly?: boolean;
  demo?: boolean;
}) {
  const [city, setCity] = useState('Mumbai'),
    [q, setQ] = useState(''),
    [connector, setConnector] = useState(''),
    [vehicle, setVehicle] = useState(''),
    [speed, setSpeed] = useState(''),
    [maxPrice, setMaxPrice] = useState(60000),
    [available, setAvailable] = useState(false),
    [filters, setFilters] = useState(false),
    [view, setView] = useState(mapOnly ? 'map' : 'split'),
    [locationMessage, setLocationMessage] = useState('');
  const filtered = useMemo(
    () => filterListings(listings, { city, q, connector, vehicle, speed, maxPrice, available }),
    [listings, city, q, connector, vehicle, speed, maxPrice, available],
  );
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
                <Leaf size={12} /> LESS RANGE ANXIETY. MORE POSSIBILITY.
              </div>
              <h1 className="text-[37px] font-semibold leading-[1.13] tracking-[-1.8px] md:text-[48px]">
                Your next charge.
                <br />
                <span className="text-teal-700">Closer than you think.</span>
              </h1>
              <p className="mt-4 max-w-lg text-[13px] leading-6 text-[#64715e]">
                Discover charging spaces shared by people and places around you.
                <br className="hidden md:block" /> A little more convenient. A lot more connected.
              </p>
            </div>
            <div className="hidden pb-1 lg:block">
              <div className="flex -space-x-2">
                {['A', 'N', 'R', 'S'].map((v, i) => (
                  <span
                    key={v}
                    className={`flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-[#edf2e7] text-xs font-bold ${['bg-[#dac8ae]', 'bg-[#c8d5bd]', 'bg-[#cbd9dc]', 'bg-[#e4cdbd]'][i]}`}
                  >
                    {v}
                  </span>
                ))}
                <span className="!ml-3 flex items-center gap-1 text-teal-800">
                  <Users size={15} />
                  <span className="text-xs font-semibold">Built around community</span>
                </span>
              </div>
              <p className="mt-3 text-xs leading-5 text-[#6e7966]">
                Your neighbourhood. Your next stop.
                <br />
                One shared network of good energy.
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
              className={`flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs font-semibold ${!vehicle ? 'border-teal-800 bg-teal-800 text-white' : 'border-stone-200 bg-white'}`}
            >
              <Zap size={14} />
              All chargers
            </button>
            <button
              onClick={() => setVehicle('car')}
              className={`flex items-center gap-2 rounded-full border px-4 py-2.5 text-xs ${vehicle === 'car' ? 'border-teal-800 bg-teal-800 text-white' : 'border-stone-200 bg-white'}`}
            >
              <Car size={15} />
              Electric cars
            </button>
            <button
              onClick={() => setVehicle('two-wheeler')}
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
              Maximum slot price: {money(maxPrice)}
              <input
                aria-label="Maximum slot price"
                type="range"
                min="5000"
                max="60000"
                step="1000"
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
              {filtered.length} spaces {city === 'All cities' ? 'across India' : `in ${city}`}
            </span>
          </h2>
          <span className="flex items-center gap-1.5 text-[10px] text-stone-500">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
            {demo ? 'Fictional demo listings' : 'Prelaunch · Host-declared listings'}
          </span>
        </div>
        <div className={`grid gap-6 ${view === 'split' ? 'lg:grid-cols-[1.06fr_1fr]' : ''}`}>
          <div className={view === 'map' ? 'hidden' : ''}>
            <div
              className={`grid gap-4 ${view === 'list' ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2'}`}
            >
              {filtered.map((l) => (
                <ChargerCard key={l.id} listing={l} demo={demo} />
              ))}
            </div>
            {filtered.length === 0 && (
              <div className="panel p-12 text-center">
                <Search className="mx-auto mb-4 text-stone-400" />
                <h3 className="text-lg font-semibold">No spaces match just yet.</h3>
                <p className="my-3 muted">Try a different city or a broader filter.</p>
                <Button
                  variant="outline"
                  onClick={() => {
                    setCity('All cities');
                    setQ('');
                    setConnector('');
                    setVehicle('');
                    setSpeed('');
                    setMaxPrice(60000);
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
              <Map listings={filtered} city={city} demo={demo} />
            </div>
          )}
        </div>
        <div className="mt-7 grid gap-4 rounded-2xl border border-[#e0e6d7] bg-[#f0f3e8] px-6 py-5 sm:grid-cols-[auto_1fr_auto]">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#e1e9d1] text-teal-800">
            <PlugIcon />
          </div>
          <div>
            <h3 className="text-sm font-semibold">Have a charger? Make room for more.</h3>
            <p className="mt-1 text-xs leading-5 text-stone-500">
              Turn your available charging time into a little extra income.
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
            Reserve time that works for you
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
export function ChargerCard({ listing: l, demo = true }: { listing: Listing; demo?: boolean }) {
  return (
    <Link
      href={`/chargers/${l.id}`}
      className="group overflow-hidden rounded-2xl border border-stone-200 bg-white transition-all hover:-translate-y-0.5 hover:shadow-lg"
    >
      <div className="relative h-40 overflow-hidden">
        <Image
          src={l.image}
          alt={`${demo ? 'Illustration of fictional' : 'Photo of host-declared'} ${l.name} charging space`}
          fill
          sizes="(max-width:640px) 100vw, 33vw"
          className="object-cover transition-transform duration-500 group-hover:scale-105"
          unoptimized
        />
        <span className="absolute left-3 top-3 rounded-md bg-white/95 px-2 py-1 text-[9px] font-semibold text-teal-900">
          {l.current === 'DC' ? '⚡ DC charging' : '↯ AC charging'}
        </span>
        <span className="absolute bottom-3 right-3 rounded-md bg-teal-950/80 px-2 py-1 text-[9px] text-white">
          {demo ? 'Demo illustration' : 'Host-provided image'}
        </span>
      </div>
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
      </div>
    </Link>
  );
}
