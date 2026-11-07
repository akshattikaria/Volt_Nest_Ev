'use client';
import Image from 'next/image';
import { ImageOff } from 'lucide-react';
import { useState } from 'react';
const fictionalImages = new Set(['/images/courtyard.svg', '/images/hub.svg', '/images/garage.svg']);
/** A failed real photo must never turn a fictional illustration into a host photograph. */
export function ListingPhoto({
  src,
  name,
  demo,
  detail = false,
}: {
  src: string;
  name: string;
  demo: boolean;
  detail?: boolean;
}) {
  const [failedSource, setFailedSource] = useState<string | null>(null);
  const unavailable = !src || failedSource === src || (!demo && fictionalImages.has(src));
  const caption = unavailable
    ? 'Photo unavailable'
    : demo
      ? detail
        ? 'Concept illustration · This is not a real charging location'
        : 'Demo illustration'
      : detail
        ? 'Host-provided image · Not physically verified'
        : 'Host-provided image';
  return (
    <>
      {unavailable ? (
        <div
          role="img"
          aria-label={`Photo unavailable for ${name}`}
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-stone-100 text-stone-500"
        >
          <ImageOff size={28} />
          <span className="text-xs">Photo unavailable</span>
        </div>
      ) : (
        <Image
          src={src}
          alt={
            demo
              ? `Illustration of fictional ${name} charging space`
              : `Host-provided image of ${name}`
          }
          fill
          sizes={detail ? '(max-width:1024px) 100vw, 60vw' : '(max-width:640px) 100vw, 33vw'}
          className="object-cover transition-transform duration-500 group-hover:scale-105"
          loading={detail ? 'eager' : 'lazy'}
          unoptimized
          onError={() => setFailedSource(src)}
        />
      )}
      <span
        className={
          detail
            ? 'absolute bottom-4 left-4 rounded-md bg-white/90 px-3 py-2 text-[10px]'
            : 'absolute bottom-3 right-3 rounded-md bg-teal-950/80 px-2 py-1 text-[9px] text-white'
        }
      >
        {caption}
      </span>
    </>
  );
}
