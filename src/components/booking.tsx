'use client';
import { SiteLink as Link } from '@/components/site-link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Clock,
  CreditCard,
  Download,
  LockKeyhole,
  MapPin,
  ShieldCheck,
  Zap,
} from 'lucide-react';
import {
  Booking,
  Listing,
  Snapshot,
  dateLabel,
  historyLabel,
  money,
  refundAmount,
} from '@/lib/domain';
import { ActionButton, Feedback, useMutation } from './actions';
import { Button } from './ui/button';
export function Checkout({ booking: b, listing: l }: { booking: Booking; listing: Listing }) {
  const m = useMutation(),
    router = useRouter();
  const [outcome, setOutcome] = useState('success'),
    [seconds, setSeconds] = useState(0),
    [bookingSeconds, setBookingSeconds] = useState(0),
    [accepted, setAccepted] = useState(false),
    [lastKey, setLastKey] = useState('');
  useEffect(() => {
    const refresh = () => {
      setSeconds(Math.max(0, Math.floor((Date.parse(b.holdUntil) - Date.now()) / 1000)));
      setBookingSeconds(Math.max(0, Math.ceil((Date.parse(b.end) - Date.now()) / 1000)));
    };
    refresh();
    const t = setInterval(refresh, 1000);
    return () => clearInterval(t);
  }, [b.holdUntil, b.end]);
  const balance = b.paymentStatus === 'deposit_paid';
  const amount = balance ? b.total - b.deposit : b.deposit;
  const bookable = l.status === 'approved' && l.available;
  const eligible =
    bookable &&
    bookingSeconds > 0 &&
    (balance ? b.status === 'confirmed' : b.status === 'held' && seconds > 0);
  async function pay(duplicate = false) {
    const key = duplicate ? lastKey : crypto.randomUUID();
    setLastKey(key);
    const result = await m.run<{ payment: { status: string } }>(
      'pay',
      { bookingId: b.id, kind: balance ? 'balance' : 'deposit', outcome, idempotencyKey: key },
      duplicate ? 'Duplicate callback safely ignored.' : 'Payment result recorded by the server.',
    );
    if (result?.payment.status === 'succeeded' && !duplicate) {
      router.push(`/bookings/${b.id}?confirmed=1`);
      router.refresh();
    }
  }
  return (
    <div className="page max-w-5xl">
      <Link href={`/bookings/${b.id}`} className="inline-flex items-center gap-2 text-xs muted">
        <ArrowLeft size={14} />
        Booking details
      </Link>
      <div className="my-8 flex items-center gap-3 text-xs text-teal-800">
        <span className="badge">1 · Choose a slot</span>
        <span>→</span>
        <span className="badge !bg-teal-800 !text-white">2 · Simulated checkout</span>
        <span>→</span>
        <span className="muted">3 · You’re booked</span>
      </div>
      <h1 className="text-3xl font-semibold">
        {balance ? 'One step closer to charging.' : 'Save your spot.'}
      </h1>
      <p className="mt-3 muted">
        This is a payment simulation. No card, UPI details, or real money required.
      </p>
      <div className="mt-8 grid gap-7 md:grid-cols-[1.2fr_1fr]">
        <section className="panel p-6">
          <h2 className="text-lg font-semibold">
            {balance ? 'Pay your remaining balance' : 'Reservation deposit'}
          </h2>
          <p className="my-4 text-xs leading-6 text-stone-500">
            The deposit is part of your total slot price.{' '}
            {l.manualApproval && !balance
              ? 'This host reviews requests. Your deposit is fully refunded if rejected.'
              : 'The backend verifies the simulated result before updating your reservation.'}
          </p>
          <div className="rounded-xl border border-dashed border-teal-200 bg-teal-50/50 p-5">
            <div className="mb-4 flex items-center gap-2 font-semibold text-teal-900">
              <CreditCard size={20} />
              VoltNest Sandbox
            </div>
            <label htmlFor="payment-outcome">Simulated gateway outcome</label>
            <select
              className="mt-2"
              id="payment-outcome"
              value={outcome}
              onChange={(e) => setOutcome(e.target.value)}
            >
              <option value="success">Successful payment</option>
              <option value="failed">Failed payment</option>
              <option value="cancelled">Cancelled payment</option>
            </select>
            <p className="mt-3 text-[10px] leading-5 muted">
              Payments run only inside this demo. A production payment provider will require
              compliance review and signed webhooks.
            </p>
          </div>
          <label className="my-5 flex items-start gap-3 text-xs font-normal leading-6">
            <input
              type="checkbox"
              className="mt-1 shrink-0"
              checked={accepted}
              onChange={(e) => setAccepted(e.target.checked)}
            />
            I understand this is a simulated payment and accept the cancellation terms below.
          </label>
          <Button
            className="w-full"
            disabled={m.busy || !accepted || !eligible}
            onClick={() => void pay()}
          >
            <LockKeyhole size={16} />
            Simulate paying {money(amount)}
            <ArrowRight size={15} />
          </Button>
          {!eligible && (
            <p role="alert" className="mt-3 text-xs text-amber-800">
              {!bookable
                ? 'This charger is unavailable. Return to your booking to cancel for a full simulated refund.'
                : bookingSeconds <= 0
                  ? 'The reserved time has ended. A new payment cannot be accepted.'
                  : b.status === 'held'
                    ? 'Your hold expired. Choose another slot.'
                    : 'This payment stage is no longer available.'}
            </p>
          )}
          {lastKey && (
            <Button
              className="mt-3 w-full"
              variant="outline"
              disabled={m.busy}
              onClick={() => void pay(true)}
            >
              Replay duplicate callback
            </Button>
          )}
          <Feedback error={m.error} message={m.message} />
        </section>
        <aside className="panel h-fit p-6">
          <h2 className="text-lg font-semibold">{l.name}</h2>
          <p className="my-2 text-xs muted">
            {l.area}, {l.city}
          </p>
          <p className="my-4 text-sm">
            {dateLabel(b.start)}
            <br />
            <span className="text-xs muted">{l.duration / 60} hour slot · Asia/Kolkata</span>
          </p>
          {b.status === 'held' && (
            <p className="mb-5 flex items-center gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800">
              <Clock size={14} />
              Hold expires in {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
            </p>
          )}
          <PriceBreakdown booking={b} />
          <CancellationTerms booking={b} />
          <p className="mt-4 text-[10px] muted">Reference {b.reference}</p>
        </aside>
      </div>
    </div>
  );
}
export function PriceBreakdown({ booking: b }: { booking: Booking }) {
  return (
    <dl className="space-y-3 text-sm">
      <div className="flex justify-between">
        <dt>Charging slot</dt>
        <dd>{money(b.total)}</dd>
      </div>
      <div className="flex justify-between text-teal-800">
        <dt>Deposit · {b.depositPercent}% included in total</dt>
        <dd>{money(b.deposit)}</dd>
      </div>
      <div className="flex justify-between text-stone-500">
        <dt>Remaining balance</dt>
        <dd>{money(b.total - b.deposit)}</dd>
      </div>
      <div className="flex justify-between border-t border-stone-200 pt-4 font-bold">
        <dt>Total</dt>
        <dd>{money(b.total)}</dd>
      </div>
    </dl>
  );
}
export function CancellationTerms({ booking: b }: { booking: Booking }) {
  return (
    <p className="mt-5 border-t border-stone-100 pt-4 text-[11px] leading-6 text-stone-500">
      Prototype policy: full refund until {b.freeCancellationHours} hours before the slot.{' '}
      {b.retainLateDeposit
        ? 'Later cancellations and no-shows retain the deposit; paid balance is refunded.'
        : 'Later cancellations also receive a full refund.'}{' '}
      Host cancellation or rejection receives a full refund. No-show grace period: {b.graceMinutes}{' '}
      minutes. All refunds are simulated. A new balance payment must be completed before the
      reserved slot ends. If the charger is unavailable or no longer approved, cancellation receives
      a full simulated refund.
    </p>
  );
}
export function BookingDetail({
  snapshot: s,
  booking: b,
  listing: l,
  receipt = false,
}: {
  snapshot: Snapshot;
  booking: Booking;
  listing: Listing;
  receipt?: boolean;
}) {
  const host = s.user?.id === l.hostId,
    driver = s.user?.id === b.driverId;
  const [code, setCode] = useState('');
  const [now] = useState(() => Date.now());
  const m = useMutation();
  const stages = [
    'Reserved',
    'Deposit paid',
    'Balance paid',
    'Checked in',
    'Charging',
    'Completed',
  ];
  const stage =
    b.sessionStatus === 'completed'
      ? 5
      : b.sessionStatus === 'charging'
        ? 4
        : b.sessionStatus === 'checked_in'
          ? 3
          : b.paymentStatus === 'paid'
            ? 2
            : b.paymentStatus === 'deposit_paid'
              ? 1
              : 0;
  const lastPayment = s.payments
    .filter((p) => p.bookingId === b.id && p.status === 'succeeded')
    .at(-1);
  const ledger = s.ledger.filter((e) => e.bookingId === b.id);
  const received = ledger
    .filter((e) => ['deposit', 'balance', 'refund'].includes(e.kind))
    .reduce((sum, e) => sum + e.amount, 0);
  const refunded = -ledger.filter((e) => e.kind === 'refund').reduce((sum, e) => sum + e.amount, 0);
  return (
    <div className="page max-w-6xl">
      <Link href="/bookings" className="no-print inline-flex items-center gap-2 text-xs muted">
        <ArrowLeft size={14} />
        My reservations
      </Link>
      <div className="my-7 flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="eyebrow">
            {receipt ? 'Simulated transaction receipt' : 'Your charging journey'}
          </p>
          <h1 className="mt-3 text-3xl font-semibold">
            {b.status === 'confirmed'
              ? 'Your spot is saved.'
              : b.status === 'completed'
                ? 'Good energy, all done.'
                : b.status === 'held'
                  ? 'Your spot is on hold.'
                  : b.status === 'pending_approval'
                    ? 'Waiting on your host.'
                    : `Booking ${b.status.replaceAll('_', ' ')}`}
          </h1>
          <p className="mt-3 font-mono text-xs text-stone-500">
            {b.reference} · {b.status.replaceAll('_', ' ')} · {b.paymentStatus.replaceAll('_', ' ')}
          </p>
        </div>
        <span className="badge">
          <ShieldCheck size={13} />
          Simulation · No real payment
        </span>
      </div>
      <div className="no-print mb-7 flex gap-1 overflow-x-auto">
        {stages.map((name, i) => (
          <div
            key={name}
            className={`min-w-24 flex-1 border-t-[3px] pt-3 text-[10px] ${i <= stage ? 'border-teal-700 text-teal-800' : 'border-stone-200 text-stone-400'}`}
          >
            {i < stage ? '✓' : i + 1} · {name}
          </div>
        ))}
      </div>
      <div className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
        <div className="space-y-5">
          <section className="panel p-6">
            <h2 className="text-xl font-semibold">{l.name}</h2>
            <p className="my-3 flex items-center gap-2 text-xs muted">
              <MapPin size={14} />
              {l.area}, {l.city} · Fictional demo
            </p>
            <p className="font-semibold">{dateLabel(b.start)}</p>
            <p className="mt-2 text-xs muted">
              Until {dateLabel(b.end)} · {l.connector} · {l.power} kW
            </p>
            {driver &&
              b.paymentStatus !== 'unpaid' &&
              !['cancelled', 'expired', 'rejected'].includes(b.status) && (
                <div className="mt-5 rounded-xl bg-[#edf3e5] p-5">
                  <p className="text-xs text-teal-800">Share this check-in code with your host</p>
                  <p className="mt-2 font-mono text-3xl font-bold tracking-[.25em] text-teal-900">
                    {b.checkInCode}
                  </p>
                  <p className="mt-3 text-[10px] muted">
                    Pay your balance before the host checks you in. Demo access instructions:{' '}
                    {l.access}
                  </p>
                </div>
              )}
            <div className="no-print mt-5 flex flex-wrap gap-3">
              {driver && b.status === 'held' && (
                <Button asChild>
                  <Link href={`/bookings/${b.id}/checkout`}>
                    Pay simulated deposit <ArrowRight size={14} />
                  </Link>
                </Button>
              )}
              {driver && b.status === 'confirmed' && b.paymentStatus === 'deposit_paid' && (
                <Button asChild>
                  <Link href={`/bookings/${b.id}/checkout`}>
                    Pay remaining {money(b.total - b.deposit)}
                    <ArrowRight size={14} />
                  </Link>
                </Button>
              )}
              {driver &&
                ['held', 'pending_approval', 'confirmed'].includes(b.status) &&
                b.sessionStatus === 'not_started' && (
                  <ActionButton
                    action="cancel"
                    input={{ bookingId: b.id }}
                    variant="outline"
                    confirm={`Cancel this booking? Your estimated simulated refund is ${money(refundAmount(b, now, l.status !== 'approved' || !l.available))}. The slot will be released.`}
                  >
                    Cancel reservation
                  </ActionButton>
                )}
              {driver && ['completed', 'confirmed'].includes(b.status) && (
                <ActionButton
                  action="dispute"
                  input={{ bookingId: b.id }}
                  variant="ghost"
                  confirm="Flag this booking as disputed for administrator review? Automated resolution is not available."
                >
                  Report an issue
                </ActionButton>
              )}
            </div>
            {b.status === 'pending_approval' && (
              <p className="mt-4 text-xs text-amber-800">
                Switch to the host demo to accept or reject this request.
              </p>
            )}
            {s.mode === 'demo' && (
              <Link
                href={`/login?next=/bookings/${b.id}`}
                className="no-print mt-5 inline-block text-xs text-teal-700 underline underline-offset-4"
              >
                Switch demo role to continue the journey →
              </Link>
            )}
          </section>
          {host && ['held', 'pending_approval', 'confirmed'].includes(b.status) && (
            <section className="panel no-print p-6">
              <p className="eyebrow mb-3">Host session controls</p>
              {b.status === 'pending_approval' && (
                <div className="flex flex-wrap gap-3">
                  <ActionButton action="accept" input={{ bookingId: b.id }}>
                    Accept request
                  </ActionButton>
                  <ActionButton
                    action="reject"
                    input={{ bookingId: b.id }}
                    variant="danger"
                    confirm="Reject this request and refund the entire simulated payment?"
                  >
                    Reject & refund
                  </ActionButton>
                </div>
              )}
              {b.status === 'confirmed' && b.sessionStatus === 'not_started' && (
                <>
                  <label htmlFor="check-in-code">Driver’s six-digit booking code</label>
                  <input
                    id="check-in-code"
                    className="my-3"
                    inputMode="numeric"
                    maxLength={6}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="Ask the driver for their code"
                  />
                  <Button
                    disabled={m.busy || code.length !== 6}
                    onClick={() =>
                      void m.run(
                        'check_in',
                        { bookingId: b.id, code, simulateArrival: s.mode === 'demo' },
                        'Driver checked in',
                      )
                    }
                  >
                    Verify code & {s.mode === 'demo' ? 'simulate arrival' : 'check in'}
                  </Button>
                  {s.mode === 'demo' && (
                    <p className="my-3 text-[10px] leading-5 muted">
                      Demo arrival explicitly bypasses the clock so future reservations can be
                      tested now. It does not bypass full payment or code verification.
                    </p>
                  )}
                  <Feedback error={m.error} message={m.message} />
                </>
              )}
              {b.sessionStatus === 'checked_in' && b.status === 'confirmed' && (
                <ActionButton action="start_session" input={{ bookingId: b.id }}>
                  Start charging session <Zap size={14} />
                </ActionButton>
              )}
              {b.sessionStatus === 'charging' && b.status === 'confirmed' && (
                <ActionButton
                  action="complete"
                  input={{ bookingId: b.id }}
                  confirm="Mark the session complete and calculate estimated host earnings and platform commission?"
                >
                  Complete charging session
                </ActionButton>
              )}
              {['held', 'pending_approval', 'confirmed'].includes(b.status) &&
                b.sessionStatus === 'not_started' && (
                  <div className="mt-4 flex flex-wrap gap-3">
                    <ActionButton
                      action="host_failure"
                      input={{ bookingId: b.id }}
                      variant="outline"
                      confirm="Simulate a host failure? The driver will receive a full simulated refund."
                    >
                      Charger failure & refund
                    </ActionButton>
                    <ActionButton
                      action="no_show"
                      input={{ bookingId: b.id }}
                      variant="ghost"
                      confirm={`Mark the driver as a no-show? This is allowed only after the ${b.graceMinutes}-minute grace period.`}
                    >
                      Mark no-show
                    </ActionButton>
                  </div>
                )}
            </section>
          )}
          <section className="panel p-6">
            <h2 className="mb-4 text-lg font-semibold">Activity trail</h2>
            <ol className="space-y-4">
              {s.history
                .filter((h) => h.bookingId === b.id)
                .map((h) => (
                  <li key={h.id} className="flex gap-3 text-xs">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-teal-600" />
                    <div>
                      <p>{historyLabel(h.event)}</p>
                      <p className="mt-1 text-[10px] muted">{dateLabel(h.createdAt)}</p>
                    </div>
                  </li>
                ))}
            </ol>
          </section>
        </div>
        <aside className="space-y-5">
          <section className="panel p-6">
            <h2 className="mb-5 text-lg font-semibold">Price, without surprises.</h2>
            <PriceBreakdown booking={b} />
            <div className="mt-4 flex justify-between rounded-lg bg-teal-50 p-3 text-xs text-teal-900">
              <span>Net simulated payment</span>
              <strong>{money(received)}</strong>
            </div>
            {refunded > 0 && (
              <p className="mt-3 text-xs text-teal-700">Refunded: {money(refunded)}</p>
            )}
            <CancellationTerms booking={b} />
            {driver && s.mode === 'demo' && lastPayment && (
              <div className="no-print mt-4">
                <ActionButton
                  action="pay"
                  input={{
                    bookingId: b.id,
                    kind: lastPayment.kind,
                    outcome: 'success',
                    idempotencyKey: lastPayment.idempotencyKey,
                  }}
                  variant="ghost"
                >
                  Replay last successful callback
                </ActionButton>
              </div>
            )}
            <div className="no-print mt-5 flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href={`/transactions/${b.id}`}>
                  <CreditCard size={14} />
                  Transaction receipt
                </Link>
              </Button>
              {receipt && (
                <Button variant="ghost" onClick={() => window.print()}>
                  <Download size={14} />
                  Print receipt
                </Button>
              )}
            </div>
            {receipt && (
              <p className="mt-4 text-[10px] leading-5 muted">
                Sandbox receipt. Not a tax invoice or proof of real payment. No GST or settlement is
                calculated.
              </p>
            )}
          </section>
          <section className="panel p-6">
            <h2 className="mb-4 text-sm font-semibold">Simulated transaction ledger</h2>
            {ledger.length ? (
              ledger.map((e) => (
                <div
                  key={e.id}
                  className="flex justify-between gap-3 border-t border-stone-100 py-3 text-[11px]"
                >
                  <span>{e.kind.replaceAll('_', ' ')}</span>
                  <span className="font-mono">{money(e.amount)}</span>
                </div>
              ))
            ) : (
              <p className="text-xs muted">No payment recorded yet.</p>
            )}
            <p className="mt-4 text-[10px] leading-5 muted">
              Host earnings and {b.commissionPercent}% platform commission are estimates recorded
              only when the session completes. No merchant settlement or payout occurs.
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}
