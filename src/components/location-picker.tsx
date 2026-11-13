'use client';
import { useEffect, useRef, useState } from 'react';
import type L from 'leaflet';

/** This picker deliberately retains only a coarse public point, never a home address. */
export function LocationPicker({
  lat,
  lng,
  onChange,
}: {
  lat: number;
  lng: number;
  onChange: (lat: number, lng: number) => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const pin = useRef<L.CircleMarker | null>(null);
  const callback = useRef(onChange);
  const [unavailable, setUnavailable] = useState(false);
  useEffect(() => {
    callback.current = onChange;
  }, [onChange]);
  useEffect(() => {
    let cancelled = false;
    let instance: L.Map | null = null;
    let resize: ResizeObserver | null = null;
    async function initialize() {
      try {
        const leaflet = await import('leaflet');
        if (cancelled || !container.current) return;
        const initial: L.LatLngTuple = [lat, lng];
        instance = leaflet.map(container.current, { scrollWheelZoom: false }).setView(initial, 12);
        map.current = instance;
        leaflet
          .tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
            maxZoom: 16,
          })
          .addTo(instance);
        pin.current = leaflet
          .circleMarker(initial, {
            radius: 12,
            color: '#115e59',
            fillColor: '#14b8a6',
            fillOpacity: 0.6,
          })
          .addTo(instance);
        instance.on('click', (event: L.LeafletMouseEvent) => {
          callback.current(
            Math.round(event.latlng.lat * 100) / 100,
            Math.round(event.latlng.lng * 100) / 100,
          );
        });
        resize = new ResizeObserver(() => instance?.invalidateSize());
        resize.observe(container.current);
      } catch {
        if (!cancelled) setUnavailable(true);
      }
    }
    void initialize();
    return () => {
      cancelled = true;
      resize?.disconnect();
      instance?.remove();
      map.current = null;
      pin.current = null;
    };
    // Initialization is intentionally separate from controlled coordinate updates below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    const point: L.LatLngTuple = [lat, lng];
    if (Number.isFinite(lat) && Number.isFinite(lng)) {
      pin.current?.setLatLng(point);
      map.current?.panTo(point, { animate: false });
    }
  }, [lat, lng]);
  return (
    <div className="col-span-full overflow-hidden rounded-xl border border-stone-200">
      <div
        ref={container}
        role="region"
        aria-label="Choose an approximate public charger location on the map"
        className="h-64 bg-stone-100"
      />
      <p className="bg-white p-3 text-[11px] leading-5 text-stone-500">
        {unavailable
          ? 'Map unavailable. Enter the approximate coordinates below.'
          : 'Select a neighbourhood on the map, or use the coordinate fields below.'}{' '}
        Public coordinates are rounded to about one kilometre. Keep your precise address and access
        codes private.
      </p>
    </div>
  );
}
