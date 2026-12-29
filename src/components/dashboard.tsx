'use client';
import { SiteLink as Link } from '@/components/site-link';
import { useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Car,
  CheckCircle2,
  Plus,
  PlugZap,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { Snapshot, POLICY, dateLabel, money } from '@/lib/domain';
import { Button } from './ui/button';
import { ActionButton, api } from './actions';
import { useRouter } from 'next/navigation';
import { PrelaunchDashboard, PrelaunchAdmin } from './prelaunch-dashboard';
function DemoDashboard({
  snapshot: s,
  kind = 'driver',
}: {
  snapshot: Snapshot;
  kind?: 'driver' | 'host' | 'admin';
}) {
  const [tab, setTab] = useState('upcoming');
  const router = useRouter();
  const mine = kind === 'host' ? s.listings.filter((l) => l.hostId === s.user?.id) : s.listings;
  const bs = s.bookings.filter(
    (b) =>
      kind === 'admin' ||
      (kind === 'host' ? mine.some((l) => l.id === b.listingId) : b.driverId === s.user?.id),
  );
  const completed = bs.filter((b) => b.sessionStatus === 'completed'),
    upcoming = bs.filter((b) => ['held', 'pending_approval', 'confirmed'].includes(b.status));
  const ledgerScope =
    kind === 'host' ? s.ledger.filter((e) => bs.some((b) => b.id === e.bookingId)) : s.ledger;
  const earnings = ledgerScope
      .filter((e) => e.kind === 'host_earning')
      .reduce((sum, e) => sum + e.amount, 0),
    commission = ledgerScope
      .filter((e) => e.kind === 'commission')
      .reduce((sum, e) => sum + e.amount, 0);
  const shown =
    tab === 'upcoming' ? upcoming : tab === 'past' ? bs.filter((b) => !upcoming.includes(b)) : bs;
  return (
    <div className="page">
      <div className="mb-8 flex flex-wrap justify-between gap-4">
        <div>
          <p className="eyebrow">
            {kind === 'host'
              ? 'Your host workspace'
              : kind === 'admin'
                ? 'Marketplace overview'
                : 'Your driver workspace'}{' '}
            · {s.mode === 'demo' ? 'Demo' : 'Account backend'}
          </p>
          <h1 className="mt-3 text-3xl font-semibold">
            {kind === 'host'
              ? 'A good host makes a difference.'
              : kind === 'admin'
                ? 'Keep the network in good hands.'
                : `Good to see you, ${s.user?.name}.`}
          </h1>
          <p className="mt-3 text-sm muted">
            {kind === 'host'
              ? 'Your spaces, your schedule, your community.'
              : kind === 'admin'
                ? 'Review fictional listings and inspect simulated booking activity.'
                : 'Your next charge and every journey after.'}
          </p>
        </div>
        <div className="flex items-start gap-2">
          <Button asChild>
            <Link href={kind === 'host' ? '/host/listings/new' : '/explore'}>
              {kind === 'host' ? (
                <>
                  <Plus size={16} />
                  Add a charger
                </>
              ) : (
                <>
                  Find a charger
                  <ArrowRight size={16} />
                </>
              )}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/login">Switch demo role</Link>
          </Button>
        </div>
      </div>
      <div className="mb-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {(kind === 'host'
          ? [
              [PlugZap, mine.length, 'Your charging spaces'],
              [CalendarDays, upcoming.length, 'Upcoming reservations'],
              [Wallet, money(earnings), 'Estimated host earnings'],
              [TrendingUp, money(commission), 'Estimated platform commission'],
            ]
          : kind === 'admin'
            ? [
                [
                  Car,
                  s.stats?.users ?? 0,
                  s.mode === 'demo' ? 'Demo personas · not real users' : 'Registered users',
                ],
                [PlugZap, s.listings.length, 'Charging spaces'],
                [CheckCircle2, completed.length, 'Completed sessions'],
                [Wallet, money(commission), 'Estimated commission'],
              ]
            : [
                [CalendarDays, upcoming.length, 'Upcoming reservations'],
                [CheckCircle2, completed.length, 'Completed charges'],
                [
                  Wallet,
                  money(
                    s.payments
                      .filter(
                        (p) => p.status === 'succeeded' && bs.some((b) => b.id === p.bookingId),
                      )
                      .reduce((sum, p) => sum + p.amount, 0),
                  ),
                  'Gross simulated payments',
                ],
                [Car, 'One network', 'Many independent hosts'],
              ]
        ).map(([Icon, value, label]) => {
          const I = Icon as typeof Car;
          return (
            <div key={String(label)} className="panel p-5">
              <I size={18} className="mb-4 text-teal-700" />
              <p className="text-2xl font-semibold">{String(value)}</p>
              <p className="mt-2 text-[11px] muted">{String(label)}</p>
            </div>
          );
        })}
      </div>
      {kind === 'host' && (
        <section className="panel mb-7 overflow-hidden">
          <div className="border-b border-stone-100 p-5">
            <h2 className="text-lg font-semibold">Your charging spaces</h2>
            <p className="mt-2 text-xs muted">
              New listings and edits require admin review before booking.
            </p>
          </div>
          <div className="divide-y divide-stone-100">
            {mine.map((l) => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <Link href={`/chargers/${l.id}`} className="font-semibold hover:text-teal-700">
                    {l.name}
                  </Link>
                  <p className="mt-1.5 text-xs muted">
                    {l.area}, {l.city} · {l.connector} · {l.power} kW · {money(l.price)}/slot
                  </p>
                  <span className="badge mt-2">
                    {l.status} · {l.available ? 'Available' : 'Paused'}
                  </span>
                </div>
                <div className="flex items-start gap-2">
                  <Button asChild variant="outline">
                    <Link href={`/host/listings/${l.id}/edit`}>Edit listing</Link>
                  </Button>
                  <ActionButton action="toggle_listing" input={{ id: l.id }} variant="outline">
                    {l.available ? 'Pause' : 'Resume'}
                  </ActionButton>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      <section className="panel overflow-hidden">
        <div className="flex flex-wrap justify-between gap-4 border-b border-stone-100 p-5">
          <h2 className="text-lg font-semibold">
            {kind === 'host' ? 'Reservations & requests' : 'Your reservations'}
          </h2>
          <div className="flex gap-1 rounded-lg bg-stone-100 p-1">
            {['upcoming', 'past', 'all'].map((t) => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`rounded-md px-3 py-1.5 text-xs capitalize ${tab === t ? 'bg-white font-semibold shadow-sm' : 'text-stone-500'}`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
        {shown.length ? (
          <div className="divide-y divide-stone-100">
            {shown.map((b) => {
              const l = s.listings.find((l) => l.id === b.listingId);
              return (
                <Link
                  key={b.id}
                  href={`/bookings/${b.id}`}
                  className="flex flex-wrap items-center justify-between gap-4 p-5 hover:bg-stone-50"
                >
                  <div className="flex items-center gap-4">
                    <div className="hidden rounded-xl bg-[#edf3e6] p-4 text-teal-800 sm:block">
                      <PlugZap size={22} />
                    </div>
                    <div>
                      <p className="font-semibold">{l?.name ?? 'Charging space'}</p>
                      <p className="mt-2 text-xs muted">
                        {dateLabel(b.start)} · {b.reference}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="text-right">
                      <span className="badge capitalize">{b.status.replaceAll('_', ' ')}</span>
                      <p className="mt-1 text-[10px] muted">
                        {b.paymentStatus.replaceAll('_', ' ')} · {money(b.total)}
                      </p>
                    </div>
                    <ArrowRight size={16} />
                  </div>
                </Link>
              );
            })}
          </div>
        ) : (
          <div className="p-12 text-center">
            <CalendarDays size={28} className="mx-auto mb-4 text-teal-700" />
            <h3 className="text-lg font-semibold">A little room for your next adventure.</h3>
            <p className="my-3 text-xs muted">No {tab === 'all' ? '' : tab} reservations yet.</p>
            <Button asChild variant="outline">
              <Link href="/explore">Explore charging spaces</Link>
            </Button>
          </div>
        )}
      </section>
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 text-xs text-stone-500">
        <div className="flex flex-wrap gap-5">
          <Link className="text-teal-700" href="/dashboard">
            Driver workspace
          </Link>
          <Link className="text-teal-700" href="/host">
            Host workspace
          </Link>
          {(s.demoAdminEnabled || s.user?.role === 'admin') && (
            <Link className="text-teal-700" href="/admin">
              Admin workspace
            </Link>
          )}
        </div>
        <button
          className="underline"
          onClick={async () => {
            await api('logout', {});
            router.push('/');
            router.refresh();
          }}
        >
          Sign out
        </button>
      </div>
      {kind === 'host' && (
        <p className="mt-6 text-[11px] leading-6 muted">
          Earnings assume a {POLICY.commissionPercent}% platform commission on completed sessions.
          These are estimates, not payouts. Hosts must have authorization and remain responsible for
          safe, operational facilities.
        </p>
      )}
    </div>
  );
}
function DemoAdmin({ snapshot: s }: { snapshot: Snapshot }) {
  return (
    <>
      <DemoDashboard snapshot={s} kind="admin" />
      <div className="page !pt-0">
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="panel p-6">
            <h2 className="section-title mb-5">Listing review</h2>
            <div className="space-y-4">
              {s.listings.map((l) => (
                <div className="rounded-xl border border-stone-200 p-4" key={l.id}>
                  <div className="flex justify-between gap-3">
                    <div>
                      <Link href={`/chargers/${l.id}`} className="font-semibold">
                        {l.name}
                      </Link>
                      <p className="mt-2 text-xs muted">
                        {l.city} · {l.connector} · {l.power} kW · {l.hostName}
                      </p>
                      <p className="mt-2 text-xs leading-5 text-stone-600">{l.description}</p>
                    </div>
                    <span className="badge h-fit">{l.status}</span>
                  </div>
                  <div className="mt-4 flex flex-wrap items-start gap-2">
                    {l.status !== 'approved' && (
                      <ActionButton action="moderate" input={{ id: l.id, status: 'approved' }}>
                        Approve
                      </ActionButton>
                    )}
                    {l.status === 'pending' && (
                      <ActionButton
                        action="moderate"
                        input={{ id: l.id, status: 'rejected' }}
                        variant="outline"
                        confirm="Reject this listing? It will remain unavailable for bookings."
                      >
                        Reject
                      </ActionButton>
                    )}
                    {l.status === 'approved' && (
                      <ActionButton
                        action="moderate"
                        input={{ id: l.id, status: 'disabled' }}
                        variant="outline"
                        confirm="Disable this listing? Existing bookings will require a host cancellation and refund."
                      >
                        Disable
                      </ActionButton>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>
          <div className="space-y-6">
            <section className="panel p-6">
              <h2 className="mb-4 text-xl font-semibold">
                Interest form · {s.waitlist.length} test entries
              </h2>
              {s.waitlist.length ? (
                s.waitlist.map((w) => (
                  <div key={w.id} className="border-t py-3 text-xs">
                    <p className="font-semibold">{w.email}</p>
                    <p className="mt-1 muted">
                      {w.city} · {w.interest} · {w.vehicle}
                    </p>
                  </div>
                ))
              ) : (
                <p className="text-xs muted">
                  No entries in this workspace yet. Submit the interest form in this browser to see
                  one here.
                </p>
              )}
            </section>
            <section className="panel p-6">
              <h2 className="mb-4 text-xl font-semibold">Simulated payment activity</h2>
              {s.payments.length ? (
                s.payments.map((p) => (
                  <Link
                    href={`/transactions/${p.bookingId}`}
                    key={p.id}
                    className="flex justify-between gap-4 border-t border-stone-100 py-3 text-xs"
                  >
                    <span>
                      {p.kind} · {p.status}
                      <span className="mt-1 block text-[10px] muted">{dateLabel(p.createdAt)}</span>
                    </span>
                    <strong>{money(p.amount)}</strong>
                  </Link>
                ))
              ) : (
                <p className="text-xs muted">
                  No transactions yet. Complete a demo checkout to see the ledger.
                </p>
              )}
            </section>
            <section className="panel p-6">
              <h2 className="mb-4 text-xl font-semibold">Cancellations & refunds</h2>
              {s.bookings
                .filter((b) => ['cancelled', 'rejected', 'no_show', 'disputed'].includes(b.status))
                .map((b) => (
                  <Link
                    href={`/bookings/${b.id}`}
                    key={b.id}
                    className="flex justify-between border-t border-stone-100 py-3 text-xs"
                  >
                    <span>
                      {b.reference} · {b.status}
                    </span>
                    <span>{b.paymentStatus}</span>
                  </Link>
                ))}
              <p className="mt-4 text-[10px] leading-5 muted">
                Disputes are flagged for manual review. This prototype does not automatically
                adjudicate or settle them.
              </p>
            </section>
          </div>
        </div>
      </div>
    </>
  );
}

export function Dashboard(props: { snapshot: Snapshot; kind?: 'driver' | 'host' | 'admin' }) {
  return props.snapshot.mode === 'demo' ? (
    <DemoDashboard {...props} />
  ) : (
    <PrelaunchDashboard {...props} />
  );
}
export function Admin({ snapshot }: { snapshot: Snapshot }) {
  return snapshot.mode === 'demo' ? (
    <DemoAdmin snapshot={snapshot} />
  ) : (
    <PrelaunchAdmin snapshot={snapshot} />
  );
}
