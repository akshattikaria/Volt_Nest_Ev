'use client';
import { SiteLink as Link } from './site-link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { ArrowRight, Clock, LockKeyhole } from 'lucide-react';
import {
  Booking,
  Listing,
  User,
  POLICY,
  indiaDate,
  money,
  overlaps,
  pricing,
  slotsFor,
} from '@/lib/domain';
import { Button } from './ui/button';
import { Feedback, useMutation } from './actions';
export function Reserve(props: { listing: Listing; user: User | null; mode: string }) {
  if (props.mode !== 'demo')
    return (
      <section className="panel p-6 lg:sticky lg:top-6" aria-label="Reservation availability">
        <span className="eyebrow">Marketplace prototype</span>
        <h2 className="my-4 text-2xl font-semibold">Reservations disabled in this mode.</h2>
        <p className="text-sm leading-7 muted">
          This host-declared charging space is not accepting reservations yet. Availability and
          charging equipment have not been physically verified by VoltNest.
        </p>
        <div className="my-5 rounded-xl bg-teal-50 p-4 text-sm leading-6 text-teal-900">
          The portfolio demo shows a zero-commission pricing model with simulated payments. Real
          charging reservations and payments are disabled.
        </div>
        <Button asChild className="w-full">
          <Link href="/how-it-works">
            Explore the walkthrough <ArrowRight size={16} />
          </Link>
        </Button>
      </section>
    );
  return <DemoReserve {...props} />;
}
function DemoReserve({
  listing: l,
  user,
  mode,
}: {
  listing: Listing;
  user: User | null;
  mode: string;
}) {
  const router = useRouter(),
    m = useMutation();
  const [now, setNow] = useState(() => Date.now());
  const [date, setDate] = useState(() => indiaDate()),
    [start, setStart] = useState(''),
    [reserved, setReserved] = useState<{ start: string; end: string }[]>([]),
    [loading, setLoading] = useState(true),
    [availabilityError, setAvailabilityError] = useState('');
  useEffect(() => {
    let active = true;
    async function refresh() {
      try {
        const r = await fetch(`/api/availability?id=${l.id}`);
        if (!r.ok) throw new Error();
        const data = await r.json();
        if (active) {
          setNow(Date.now());
          setReserved(data);
          setLoading(false);
          setAvailabilityError('');
        }
      } catch {
        if (active) {
          setAvailabilityError('Could not check availability. Please reload.');
          setLoading(false);
        }
      }
    }
    void refresh();
    const timer = setInterval(refresh, 15000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [l.id]);
  const slots = slotsFor(l, date);
  const p = pricing(l.price);
  return (
    <div className="panel p-6 lg:sticky lg:top-6">
      <div className="mb-5 flex items-end gap-2">
        <strong className="text-3xl text-teal-900">{money(l.price)}</strong>
        <span className="pb-1 text-xs muted">/ {l.duration / 60} hour slot</span>
      </div>
      <div className="mb-5 flex items-center gap-2 rounded-lg bg-[#f0f4e9] p-3 text-[11px] text-teal-800">
        <Clock size={15} />
        Reserved time · Energy delivery may vary
      </div>
      <h2 className="mb-4 text-lg font-semibold">Make time for a charge.</h2>
      <label htmlFor="booking-date">Charging date · India time</label>
      <input
        id="booking-date"
        type="date"
        value={date}
        min={indiaDate(new Date(now))}
        max={indiaDate(new Date(now + 89 * 86400000))}
        onChange={(e) => {
          setDate(e.target.value);
          setStart('');
        }}
        className="mt-2"
      />
      <p className="mb-2 mt-5 text-xs font-semibold">Choose your time · IST</p>
      {loading ? (
        <div
          className="skeleton h-20 rounded-xl"
          role="status"
          aria-label="Checking available slots"
        />
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {slots.map((slot) => {
            const disabled =
              Date.parse(slot.start) <= now ||
              reserved.some((b) => overlaps(slot, b)) ||
              !l.available ||
              l.status !== 'approved' ||
              !!availabilityError;
            return (
              <button
                key={slot.start}
                disabled={disabled}
                onClick={() => setStart(slot.start)}
                className={`rounded-lg border px-2 py-3 text-[11px] disabled:cursor-not-allowed disabled:bg-stone-100 disabled:text-stone-400 ${start === slot.start ? 'border-teal-800 bg-teal-800 text-white' : 'border-stone-200 hover:border-teal-700'}`}
                aria-pressed={start === slot.start}
              >
                {new Date(slot.start).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                  timeZone: 'Asia/Kolkata',
                })}{' '}
                –{' '}
                {new Date(slot.end).toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                  timeZone: 'Asia/Kolkata',
                })}
              </button>
            );
          })}
        </div>
      )}
      {!loading &&
        slots.every((s) => Date.parse(s.start) <= now || reserved.some((b) => overlaps(s, b))) && (
          <p className="mt-3 text-xs text-amber-800">No slots left on this date. Try tomorrow.</p>
        )}
      <div className="my-5 space-y-3 border-y border-stone-100 py-4 text-xs">
        <div className="flex justify-between">
          <span>Pay now · {POLICY.depositPercent}% deposit</span>
          <strong>{money(p.deposit)}</strong>
        </div>
        <div className="flex justify-between text-stone-500">
          <span>Pay before charging</span>
          <span>{money(p.balance)}</span>
        </div>
        <div className="flex justify-between text-sm font-bold">
          <span>Total slot price</span>
          <span>{money(p.total)}</span>
        </div>
      </div>
      {mode === 'supabase' ? (
        <div className="rounded-xl bg-amber-50 p-4 text-xs leading-5 text-amber-900">
          Reservations are disabled in this mode.{' '}
          <Link className="underline" href="/waitlist">
            Join the waitlist
          </Link>{' '}
          to explore the interest-form workflow.
        </div>
      ) : user ? (
        <Button
          className="w-full"
          disabled={!start || m.busy || !!availabilityError}
          onClick={async () => {
            const b = await m.run<Booking>(
              'hold',
              { listingId: l.id, start },
              'Slot held. Opening simulated checkout…',
            );
            if (b) router.push(`/bookings/${b.id}/checkout`);
          }}
        >
          Reserve this slot <ArrowRight size={16} />
        </Button>
      ) : (
        <Button asChild className="w-full">
          <Link href={`/login?next=/chargers/${l.id}`}>
            Choose a demo account <ArrowRight size={16} />
          </Link>
        </Button>
      )}
      <Feedback error={m.error || availabilityError} message={m.message} />
      <p className="mt-4 text-center text-[10px] leading-5 text-stone-500">
        <LockKeyhole size={11} className="mr-1 inline" />
        Simulated checkout. No real money.
        <br />
        Free cancellation up to {POLICY.freeCancellationHours} hours before your slot.{' '}
        {POLICY.retainLateDeposit
          ? 'Later cancellation retains the deposit; any paid balance is refunded.'
          : 'Later cancellations also receive a full refund.'}{' '}
        Host failure is refunded in full.
      </p>
      {l.manualApproval && (
        <p className="mt-3 text-xs text-amber-800">
          Host approval required after deposit. Rejection triggers a full simulated refund.
        </p>
      )}
    </div>
  );
}
