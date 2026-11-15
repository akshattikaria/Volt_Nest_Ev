import { SiteLink as Link } from '@/components/site-link';
import Image from 'next/image';
import { notFound } from 'next/navigation';
import { ArrowLeft, Car, Check, Clock, MapPin, ShieldCheck, Zap } from 'lucide-react';
import { getListing } from '@/lib/server/repository';
import { context } from '@/lib/server/context';
import { ListingPhoto } from '@/components/listing-photo';
import { Reserve } from '@/components/reserve';
import { TrustNote } from '@/components/shell';
export default async function ListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [s, l] = await Promise.all([context(), getListing(id)]);
  if (!l) return notFound();
  return (
    <div className="page">
      <Link href="/explore" className="mb-6 inline-flex items-center gap-2 text-xs text-stone-500">
        <ArrowLeft size={14} />
        Back to charging spaces
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
        <div>
          <span className="badge mb-3">
            {s.mode === 'demo' ? 'Fictional demo' : 'Host-declared'} · {l.current} charging
          </span>
          <h1 className="text-3xl font-semibold md:text-4xl">{l.name}</h1>
          <p className="mt-3 flex items-center gap-1.5 text-sm muted">
            <MapPin size={15} />
            {l.area}, {l.city} · Approximate location
          </p>
        </div>
        <span className="badge !bg-amber-50 !text-amber-800">
          {l.status === 'approved'
            ? s.mode === 'demo'
              ? 'Demo listing approved'
              : 'Listing approved'
            : 'Awaiting moderation'}{' '}
          · Not physically verified
        </span>
      </div>
      <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
        <div>
          <div className="relative h-64 overflow-hidden rounded-2xl md:h-[400px]">
            <ListingPhoto src={l.image} name={l.name} demo={s.mode === 'demo'} detail />
          </div>
          {(l.photos?.length ?? 0) > 1 && (
            <div className="mt-3 grid grid-cols-3 gap-3" aria-label="Host-provided charger photos">
              {l.photos!.slice(1).map((photo, i) => (
                <a
                  key={photo}
                  href={photo}
                  target="_blank"
                  rel="noreferrer"
                  className="relative h-28 overflow-hidden rounded-xl"
                >
                  <Image
                    src={photo}
                    alt={`Host-provided photo ${i + 2} of ${l.name}`}
                    fill
                    sizes="200px"
                    className="object-cover"
                    unoptimized
                  />
                </a>
              ))}
            </div>
          )}
          <div className="my-6 grid grid-cols-3 gap-3">
            {[
              [Zap, `${l.power} kW`, `${l.current} power`],
              [Car, l.connector, l.vehicles.join(', ')],
              [Clock, `${l.duration / 60} hours`, 'Per reserved slot'],
            ].map(([Icon, title, sub]) => {
              const I = Icon as typeof Zap;
              return (
                <div key={String(title)} className="panel p-4">
                  <I size={20} className="mb-3 text-teal-700" />
                  <p className="font-bold">{String(title)}</p>
                  <p className="mt-1 text-[10px] muted">{String(sub)}</p>
                </div>
              );
            })}
          </div>
          <h2 className="section-title">A good place to plug in.</h2>
          <p className="my-4 text-sm leading-7 text-stone-600">{l.description}</p>
          <TrustNote />
          <div className="my-7 border-y border-stone-200 py-6">
            <h2 className="mb-4 text-lg font-semibold">Little things that make it easier</h2>
            <div className="flex flex-wrap gap-4">
              {l.amenities.map((a) => (
                <span key={a} className="flex items-center gap-2 text-xs">
                  <Check size={15} className="text-teal-700" />
                  {a}
                </span>
              ))}
            </div>
          </div>
          <div className="grid gap-6 sm:grid-cols-2">
            <div>
              <h2 className="mb-3 text-lg font-semibold">Your host</h2>
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#e2ead7] text-lg font-bold text-teal-800">
                  {l.hostName[0]}
                </div>
                <div>
                  <p className="font-semibold">{l.hostName}</p>
                  <p className="mt-1 text-[11px] muted">Independent facility operator</p>
                </div>
              </div>
            </div>
            <div>
              <h2 className="mb-3 text-lg font-semibold">Hours & access</h2>
              <p className="text-xs leading-6 text-stone-600">
                {l.schedules?.length ? (
                  l.schedules.map((day) => (
                    <span className="block" key={day.day}>
                      {
                        [
                          'Sunday',
                          'Monday',
                          'Tuesday',
                          'Wednesday',
                          'Thursday',
                          'Friday',
                          'Saturday',
                        ][day.day]
                      }{' '}
                      · {String(Math.floor(day.opens / 60)).padStart(2, '0')}:
                      {String(day.opens % 60).padStart(2, '0')}–
                      {String(Math.floor(day.closes / 60)).padStart(2, '0')}:
                      {String(day.closes % 60).padStart(2, '0')} IST
                    </span>
                  ))
                ) : (
                  <>
                    Daily · {String(l.opens).padStart(2, '0')}:00–
                    {l.closes === 24 ? '24' : String(l.closes).padStart(2, '0')}:00 IST
                  </>
                )}
                <br />
                {l.access}
              </p>
            </div>
          </div>
          <div className="mt-7 rounded-xl bg-stone-100 p-5 text-xs leading-6 text-stone-600">
            <ShieldCheck size={18} className="mb-2 text-teal-700" />
            Hosts are responsible for authorized, safe, functional facilities. VoltNest connects you
            with hosts and does not own, install, or operate chargers. A standard socket is not
            automatically safe or compatible with an EV.{' '}
            {l.residential &&
              'Residential pins are approximate; exact addresses are never shown publicly.'}
          </div>
        </div>
        <div>
          <Reserve listing={l} user={s.user} mode={s.mode} />
        </div>
      </div>
    </div>
  );
}
