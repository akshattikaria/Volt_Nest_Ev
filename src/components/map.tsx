'use client';
import { useEffect, useRef, useState } from 'react';
import type L from 'leaflet';
import { Listing, money } from '@/lib/domain';
export default function ChargerMap({
  listings,
  city,
  demo = true,
}: {
  listings: Listing[];
  city: string;
  demo?: boolean;
}) {
  const el = useRef<HTMLDivElement>(null),
    map = useRef<L.Map | null>(null);
  const [error, setError] = useState(false);
  const [tileError, setTileError] = useState(false);
  useEffect(() => {
    let cancelled = false;
    let instance: L.Map | null = null;
    let observer: ResizeObserver | null = null;
    async function init() {
      try {
        const leaflet = await import('leaflet');
        if (cancelled || !el.current) return;
        const m = leaflet
          .map(el.current, {
            scrollWheelZoom: false,
            zoomControl: true,
            zoomAnimation: false,
            fadeAnimation: false,
            markerZoomAnimation: false,
          })
          .setView([19.077, 72.866], 12);
        instance = m;
        map.current = m;
        leaflet
          .tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
            maxZoom: 18,
          })
          .on('tileerror', () => {
            if (!cancelled) setTileError(true);
          })
          .on('tileload', () => {
            if (!cancelled) setTileError(false);
          })
          .addTo(m);
        const coords: L.LatLngTuple[] = [];
        for (const l of listings) {
          coords.push([l.lat, l.lng]);
          const marker = leaflet.marker([l.lat, l.lng], {
            icon: leaflet.divIcon({
              className: 'price-pin',
              html: money(l.price),
              iconAnchor: [24, 15],
            }),
          });
          const node = document.createElement('div');
          const title = document.createElement('strong');
          title.textContent = l.name;
          const text = document.createElement('p');
          text.textContent = `${demo ? 'Fictional demo' : 'Host-declared'} · ${l.power} kW · ${l.connector}`;
          const a = document.createElement('a');
          a.href = `/chargers/${l.id}`;
          a.textContent = 'View charger →';
          node.append(title, text, a);
          marker.bindPopup(node).addTo(m);
        }
        if (coords.length) m.fitBounds(coords, { padding: [65, 65], maxZoom: 13, animate: false });
        else
          m.setView(
            city === 'Delhi'
              ? [28.61, 77.21]
              : city === 'Pune'
                ? [18.52, 73.85]
                : city === 'Bengaluru'
                  ? [12.97, 77.59]
                  : [19.077, 72.866],
            12,
          );
        m.invalidateSize();
        observer = new ResizeObserver(() => m.invalidateSize({ animate: false }));
        observer.observe(el.current);
      } catch {
        setError(true);
      }
    }
    void init();
    return () => {
      cancelled = true;
      observer?.disconnect();
      instance?.stop();
      instance?.remove();
      map.current = null;
    };
  }, [listings, city, demo]);
  return (
    <div className="relative h-full min-h-[360px] overflow-hidden rounded-2xl border border-stone-200">
      <div
        ref={el}
        className="h-full min-h-[360px]"
        role="region"
        aria-label={`Map showing approximate ${demo ? 'fictional' : 'host-declared'} charger locations`}
      />
      {tileError && (
        <div className="absolute left-14 right-3 top-3 z-[400] rounded-lg bg-white/95 p-3 text-[10px] text-amber-900 shadow-sm">
          Map tiles could not load. The charger list and pins remain available.
        </div>
      )}
      {error && (
        <div className="absolute inset-0 grid place-items-center bg-stone-100 p-6 text-center">
          Map unavailable. Browse the charger list to continue.
        </div>
      )}
      <div className="pointer-events-none absolute bottom-7 left-1/2 z-[400] w-max max-w-[90%] -translate-x-1/2 rounded-full border border-white bg-white/95 px-4 py-2 text-[10px] shadow-md">
        {demo ? 'Fictional locations' : 'Host-declared locations'} · Approximate pins · Not verified
      </div>
    </div>
  );
}
