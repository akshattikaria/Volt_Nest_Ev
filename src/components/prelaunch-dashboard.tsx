'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SiteLink as Link } from '@/components/site-link';
import Image from 'next/image';
import {
  ArrowRight,
  Bookmark,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FilePenLine,
  Heart,
  MapPin,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Users,
} from 'lucide-react';
import type { Snapshot } from '@/lib/domain';
import { dateLabel } from '@/lib/domain';
import { reviewApplicationSchema } from '@/lib/prelaunch';
import type {
  AdminQueueName,
  AdminQueuePage,
  AdminQueueQuery,
  HostApplication,
  QueuePagination,
} from '@/lib/prelaunch';
import { Button } from './ui/button';
import { ActionButton, Feedback, useMutation } from './actions';
import { PublicationControls } from './publication-controls';

const labels: Record<string, string> = {
  draft: 'Draft',
  submitted: 'In review',
  changes_requested: 'Changes requested',
  approved: 'Approved',
  rejected: 'Not approved',
};
function ApplicationBadge({ status }: { status: string }) {
  return (
    <span
      className={`badge ${status === 'approved' ? '!bg-teal-50 !text-teal-800' : status === 'changes_requested' || status === 'rejected' ? '!bg-amber-50 !text-amber-900' : ''}`}
    >
      {labels[status] ?? status}
    </span>
  );
}
function Metric({
  icon: Icon,
  value,
  label,
}: {
  icon: typeof Users;
  value: string | number;
  label: string;
}) {
  return (
    <div className="panel p-5">
      <Icon size={20} className="mb-4 text-teal-700" />
      <p className="text-2xl font-semibold">{value}</p>
      <p className="mt-2 text-xs text-stone-500">{label}</p>
    </div>
  );
}

export function PrelaunchDashboard({
  snapshot,
  kind = 'driver',
}: {
  snapshot: Snapshot;
  kind?: 'driver' | 'host' | 'admin';
}) {
  const data = snapshot.prelaunch;
  const applications = data?.applications.filter((a) => a.ownerId === snapshot.user?.id) ?? [];
  const saved = snapshot.listings.filter((l) => data?.savedIds.includes(l.id));
  if (kind === 'admin') return <PrelaunchAdmin snapshot={snapshot} />;
  return (
    <div className="page">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-5">
        <div>
          <p className="eyebrow">Your {kind} workspace · Prelaunch</p>
          <h1 className="mt-3 text-3xl font-semibold">
            {kind === 'host'
              ? 'Make space for something good.'
              : `Welcome back, ${snapshot.user?.name ?? 'neighbour'}.`}
          </h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-stone-500">
            {kind === 'host'
              ? 'Prepare your authorised charging space, save your progress, and track your application.'
              : 'Tell us what you drive, save spaces that interest you, and be ready when your city launches.'}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button asChild>
            <Link href={kind === 'host' ? '/host/listings/new' : '/explore'}>
              {kind === 'host' ? <Plus size={16} /> : <Search size={16} />}
              {kind === 'host' ? 'New host application' : 'Explore charging spaces'}
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href="/account">Account settings</Link>
          </Button>
        </div>
      </div>
      <div className="mb-7 rounded-2xl border border-teal-100 bg-teal-50 p-5">
        <p className="flex items-center gap-2 text-sm font-semibold text-teal-950">
          <Clock3 size={18} />
          Building the network before opening reservations.
        </p>
        <p className="mt-2 text-xs leading-6 text-teal-900">
          VoltNest takes no booking commission. When reservations launch, charging fees will be paid
          directly to hosts. There are no deposits or charging payments to make during prelaunch.
        </p>
      </div>
      <div className="mb-8 grid gap-4 sm:grid-cols-3">
        {kind === 'host' ? (
          <>
            <Metric icon={FilePenLine} value={applications.length} label="Your applications" />
            <Metric
              icon={ClipboardList}
              value={applications.filter((a) => a.status === 'submitted').length}
              label="Awaiting review"
            />
            <Metric
              icon={CheckCircle2}
              value={applications.filter((a) => a.status === 'approved').length}
              label="Approved spaces · reservations closed"
            />
          </>
        ) : (
          <>
            <Metric
              icon={Bookmark}
              value={data?.savedIds.length ?? 0}
              label="Saved charging spaces"
            />
            <Metric
              icon={MapPin}
              value={data?.profile?.city || 'Choose a city'}
              label="Your launch city"
            />
            <Metric
              icon={Heart}
              value={data?.profile?.vehicle?.replaceAll('-', ' ') || 'Add your vehicle'}
              label="Vehicle interest"
            />
          </>
        )}
      </div>
      {kind === 'host' ? (
        <section className="panel overflow-hidden">
          <div className="border-b border-stone-100 p-6">
            <h2 className="text-xl font-semibold">Your host applications</h2>
            <p className="mt-2 text-xs text-stone-500">
              Drafts remain private. Approval confirms listing review, not electrical safety or
              physical charger availability.
            </p>
          </div>
          {applications.length ? (
            <div className="divide-y divide-stone-100">
              {applications.map((application) => (
                <ApplicationRow key={application.id} application={application} />
              ))}
            </div>
          ) : (
            <Empty
              icon={FilePenLine}
              title="Every shared charge starts with a space."
              text="Start a draft with just a name and neighbourhood. You can add technical details, photos and hours later."
              href="/host/listings/new"
              action="Start your first application"
            />
          )}
        </section>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <section className="panel overflow-hidden">
            <div className="border-b border-stone-100 p-6">
              <h2 className="text-xl font-semibold">Saved for later</h2>
              <p className="mt-2 text-xs text-stone-500">
                A shortlist of spaces to revisit when reservations open.
              </p>
            </div>
            {saved.length ? (
              <div className="divide-y divide-stone-100">
                {saved.map((listing) => (
                  <div
                    key={listing.id}
                    className="flex flex-wrap items-center justify-between gap-4 p-5"
                  >
                    <div>
                      <Link
                        href={`/chargers/${listing.id}`}
                        className="font-semibold text-teal-900"
                      >
                        {listing.name}
                      </Link>
                      <p className="mt-2 text-xs text-stone-500">
                        {listing.area}, {listing.city} · {listing.connector} · {listing.power} kW
                      </p>
                    </div>
                    <ActionButton
                      action="toggle_saved"
                      input={{ listingId: listing.id }}
                      variant="ghost"
                    >
                      Remove saved space
                    </ActionButton>
                  </div>
                ))}
              </div>
            ) : (
              <Empty
                icon={Bookmark}
                title="Good spaces, kept close."
                text="Save a host-declared charging space from Explore to build your shortlist. No reservation is created."
                href="/explore"
                action="Explore charging spaces"
              />
            )}
            {(data?.savedIds.length ?? 0) > saved.length && (
              <div className="border-t border-stone-100 px-6 py-4 text-xs leading-6 text-stone-500">
                <p>
                  Some saved spaces are currently unavailable. They will reappear here if
                  publication resumes.
                </p>
                <div className="mt-3">
                  <ActionButton
                    action="clear_unavailable_saved"
                    input={{}}
                    variant="ghost"
                    confirm="Remove bookmarks for spaces that are currently unavailable? Bookmarks for spaces still visible in Explore will be kept."
                  >
                    Remove unavailable saves
                  </ActionButton>
                </div>
              </div>
            )}
          </section>
          <section className="panel h-fit p-6">
            <h2 className="text-xl font-semibold">Your launch preferences</h2>
            <dl className="my-5 space-y-4 text-sm">
              <div>
                <dt className="text-xs text-stone-500">City</dt>
                <dd className="mt-1">{data?.profile?.city || 'Not set yet'}</dd>
              </div>
              <div>
                <dt className="text-xs text-stone-500">I’m interested in</dt>
                <dd className="mt-1 capitalize">
                  {data?.profile?.interest === 'both'
                    ? 'Driving and hosting'
                    : data?.profile?.interest || 'Not set yet'}
                </dd>
              </div>
            </dl>
            <Button asChild variant="outline">
              <Link href="/account">
                Update preferences <ArrowRight size={15} />
              </Link>
            </Button>
            <p className="mt-5 text-xs leading-6 text-stone-500">
              Own an authorised charger? Your account can also be a host account.
            </p>
            <Link href="/host" className="mt-3 inline-block text-sm font-semibold text-teal-800">
              Open host workspace →
            </Link>
          </section>
        </div>
      )}
      {data?.reviews.length ? (
        <section className="panel mt-7 p-6">
          <h2 className="mb-4 text-xl font-semibold">Recent application activity</h2>
          <div className="space-y-3">
            {data.reviews.slice(0, 10).map((review) => (
              <div key={review.id} className="rounded-xl bg-stone-50 p-4 text-xs">
                <p className="font-semibold capitalize">{labels[review.status] ?? review.status}</p>
                <p className="mt-2 whitespace-pre-wrap leading-6 text-stone-600">{review.reason}</p>
                <p className="mt-2 text-[10px] text-stone-400">{dateLabel(review.createdAt)}</p>
              </div>
            ))}
          </div>
        </section>
      ) : null}
      <div className="mt-7 flex flex-wrap gap-5 text-xs text-teal-800">
        <Link href="/dashboard">Driver workspace</Link>
        <Link href="/host">Host workspace</Link>
        <Link href="/account">Account & privacy</Link>
        {snapshot.user?.role === 'admin' && <Link href="/admin">Administration</Link>}
      </div>
    </div>
  );
}

function ApplicationRow({ application }: { application: HostApplication }) {
  const details = application.details;
  const progress = ['draft', 'submitted', 'approved'];
  const active = application.status === 'approved' ? 2 : application.status === 'submitted' ? 1 : 0;
  return (
    <article className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold">{details.name || 'Untitled charging space'}</h3>
          <p className="mt-2 text-xs text-stone-500">
            {[details.area, details.city].filter(Boolean).join(', ') || 'Add a neighbourhood'}
            {details.connector ? ` · ${details.connector}` : ''}
            {details.power ? ` · ${details.power} kW` : ''}
          </p>
        </div>
        <ApplicationBadge status={application.status} />
      </div>
      <ol className="my-5 flex max-w-md gap-2" aria-label="Application progress">
        {progress.map((step, index) => (
          <li key={step} className="flex-1">
            <div
              className={`mb-2 h-1 rounded-full ${index <= active ? 'bg-teal-700' : 'bg-stone-100'}`}
            />
            <span
              className={`text-[10px] ${index === active ? 'font-semibold text-teal-800' : 'text-stone-400'}`}
            >
              {index + 1}. {index === 1 ? 'Review' : labels[step]}
            </span>
          </li>
        ))}
      </ol>
      {application.reviewReason && (
        <p className="mb-4 rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-900">
          {application.reviewReason}
        </p>
      )}
      <PublicationControls application={application} />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-[10px] text-stone-400">
          Revision {application.revision} · Updated {dateLabel(application.updatedAt)}
        </p>
        <Button asChild variant="outline">
          <Link href={`/host/listings/${application.id}/edit`}>
            {application.status === 'submitted'
              ? 'View application'
              : application.status === 'changes_requested'
                ? 'Revise application'
                : 'Open application'}{' '}
            <ArrowRight size={14} />
          </Link>
        </Button>
      </div>
    </article>
  );
}

function Empty({
  icon: Icon,
  title,
  text,
  href,
  action,
}: {
  icon: typeof Users;
  title: string;
  text: string;
  href: string;
  action: string;
}) {
  return (
    <div className="px-6 py-12 text-center">
      <Icon size={28} className="mx-auto mb-4 text-teal-700" />
      <h3 className="text-lg font-semibold">{title}</h3>
      <p className="mx-auto my-4 max-w-lg text-xs leading-6 text-stone-500">{text}</p>
      <Button asChild variant="outline">
        <Link href={href}>{action}</Link>
      </Button>
    </div>
  );
}

class AdminQueueError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
    this.name = 'AdminQueueError';
  }
}
function authorizationDenied(error: unknown) {
  return error instanceof AdminQueueError && (error.status === 401 || error.status === 403);
}
async function fetchAdminQueue(query: AdminQueueQuery, signal?: AbortSignal) {
  const params = new URLSearchParams({
    queue: query.queue,
    page: String(query.page),
    pageSize: String(query.pageSize),
    q: query.q.trim(),
    status: query.status,
  });
  const response = await fetch(`/api/prelaunch/queue?${params}`, { cache: 'no-store', signal });
  const result = await response.json().catch(() => null);
  if (!response.ok)
    throw new AdminQueueError(
      typeof result?.error === 'string' ? result.error : 'Could not load the review queue.',
      response.status,
    );
  if (result?.queue !== query.queue || !Array.isArray(result?.items) || !result?.pagination)
    throw new Error('The review queue response could not be read. Please retry.');
  return result as AdminQueuePage;
}
function useAdminQueue(queue: AdminQueueName) {
  const [data, setData] = useState<AdminQueuePage | null>(null);
  const [applied, setApplied] = useState<AdminQueueQuery>({
    queue,
    page: 1,
    pageSize: 20,
    q: '',
    status: '',
  });
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const request = useRef(0);
  const mounted = useRef(false);
  // Review callbacks may finish after a different search was submitted. They must
  // refresh the latest request, including a failed query waiting to be retried.
  const requested = useRef(applied);
  const load = useCallback(async (query: AdminQueueQuery, signal?: AbortSignal) => {
    if (!mounted.current) return;
    const current = ++request.current;
    const nextQuery = { ...query, q: query.q.trim() };
    requested.current = nextQuery;
    setBusy(true);
    setError('');
    try {
      const result = await fetchAdminQueue(nextQuery, signal);
      if (!signal?.aborted && current === request.current) {
        const loadedQuery = { ...nextQuery, page: result.pagination.page };
        requested.current = loadedQuery;
        setData(result);
        setApplied(loadedQuery);
      }
    } catch (e) {
      if (!signal?.aborted && current === request.current) {
        if (authorizationDenied(e)) setData(null);
        setError(e instanceof Error ? e.message : 'Could not load the review queue.');
      }
    } finally {
      if (!signal?.aborted && current === request.current) setBusy(false);
    }
  }, []);
  const refresh = useCallback(() => load(requested.current), [load]);
  useEffect(() => {
    mounted.current = true;
    const controller = new AbortController();
    const current = ++request.current;
    const query = { queue, page: 1, pageSize: 20, q: '', status: '' };
    requested.current = query;
    void fetchAdminQueue(query, controller.signal).then(
      (result) => {
        if (controller.signal.aborted || current !== request.current) return;
        const loadedQuery = { ...query, page: result.pagination.page };
        requested.current = loadedQuery;
        setData(result);
        setApplied(loadedQuery);
        setBusy(false);
      },
      (e: unknown) => {
        if (controller.signal.aborted || current !== request.current) return;
        if (authorizationDenied(e)) setData(null);
        setError(e instanceof Error ? e.message : 'Could not load the review queue.');
        setBusy(false);
      },
    );
    return () => {
      mounted.current = false;
      controller.abort();
      request.current += 1;
    };
  }, [queue]);
  return { data, applied, busy, error, load, refresh };
}

type QueueState = ReturnType<typeof useAdminQueue>;
function QueueControls({ state, label }: { state: QueueState; label: string }) {
  if (!state.data) return null;
  const pagination: QueuePagination = state.data.pagination;
  const pages = Math.max(1, Math.ceil(pagination.total / pagination.pageSize));
  return (
    <nav
      className="mt-5 flex flex-wrap items-center justify-between gap-3"
      aria-label={`${label} pages`}
    >
      <Button
        variant="ghost"
        disabled={state.busy || pagination.page <= 1}
        onClick={() => void state.load({ ...state.applied, page: pagination.page - 1 })}
      >
        Previous
      </Button>
      <span className="text-xs text-stone-500" role="status">
        Page {pagination.page} of {pages} · {pagination.total}{' '}
        {pagination.total === 1 ? 'result' : 'results'}
      </span>
      <Button
        variant="ghost"
        disabled={state.busy || pagination.page >= pages}
        onClick={() => void state.load({ ...state.applied, page: pagination.page + 1 })}
      >
        Next
      </Button>
    </nav>
  );
}
function QueueFeedback({ state }: { state: QueueState }) {
  return (
    <>
      <Feedback error={state.error} />
      {state.busy && (
        <p role="status" className="my-3 text-xs text-teal-800">
          Loading review queue…
        </p>
      )}
    </>
  );
}

export function PrelaunchAdmin({ snapshot }: { snapshot: Snapshot }) {
  const data = snapshot.prelaunch;
  return (
    <div className="page">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-5">
        <div>
          <p className="eyebrow">Administration · Prelaunch</p>
          <h1 className="mt-3 text-3xl font-semibold">A network worth trusting.</h1>
          <p className="mt-3 max-w-2xl text-sm leading-7 text-stone-500">
            Review host applications, protect personal data, and prepare for launch. No charging
            transactions are collected.
          </p>
        </div>
        <Button asChild variant="outline">
          <Link href="/account/security">
            <ShieldCheck size={16} />
            Administrator security
          </Link>
        </Button>
      </div>
      <div className="mb-7 grid gap-4 sm:grid-cols-3">
        <Metric
          icon={Users}
          value={data?.stats?.users ?? snapshot.stats?.users ?? 0}
          label="Registered accounts"
        />
        <Metric
          icon={ClipboardList}
          value={data?.pagination.total ?? 0}
          label="Host applications"
        />
        <Metric icon={Heart} value={data?.stats?.waitlist ?? 0} label="Waitlist interests" />
      </div>
      <div className="grid gap-6 xl:grid-cols-[1.5fr_1fr]">
        <ApplicationQueue />
        <div className="space-y-6">
          <PrivacyQueue />
          <WaitlistQueue />
        </div>
      </div>
    </div>
  );
}

function ApplicationQueue() {
  const state = useAdminQueue('applications');
  const [q, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const applications = state.data?.queue === 'applications' ? state.data.items : [];
  return (
    <section className="panel p-6" aria-labelledby="application-queue-title" aria-busy={state.busy}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="application-queue-title" className="text-xl font-semibold">
          Application review
        </h2>
        <Button
          variant="ghost"
          disabled={state.busy}
          onClick={() => void state.refresh()}
          aria-label="Refresh applications"
        >
          <RefreshCw size={16} />
          Refresh
        </Button>
      </div>
      <p className="mt-2 text-xs leading-6 text-stone-500">
        Review authorisation declarations and listing quality. Approval does not certify electrical
        safety. Administrator actions require a second authentication factor.
      </p>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void state.load({ ...state.applied, page: 1, q, status });
        }}
        className="my-5 flex flex-wrap gap-3"
      >
        <label className="min-w-44 flex-1">
          <span className="sr-only">Search applications</span>
          <input
            value={q}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={100}
            placeholder="Search name or city"
          />
        </label>
        <label>
          <span className="sr-only">Application status</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {Object.entries(labels).map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <Button disabled={state.busy} variant="outline">
          <Search size={16} />
          Search
        </Button>
      </form>
      <QueueFeedback state={state} />
      <fieldset disabled={state.busy} className="min-w-0 space-y-4">
        {applications.map((application) => (
          <ApplicationReview
            key={`${application.id}-${application.revision}`}
            application={application}
            onReviewed={state.refresh}
          />
        ))}
      </fieldset>
      {!state.busy && !applications.length && !state.error && (
        <p className="rounded-xl bg-stone-50 p-8 text-center text-sm text-stone-500">
          No applications match this view.
        </p>
      )}
      <QueueControls state={state} label="Application review" />
    </section>
  );
}

function PrivacyQueue() {
  const state = useAdminQueue('privacy');
  const [q, setQuery] = useState('');
  const [status, setStatus] = useState('');
  const requests = state.data?.queue === 'privacy' ? state.data.items : [];
  return (
    <section className="panel p-6" aria-labelledby="privacy-queue-title" aria-busy={state.busy}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="privacy-queue-title" className="text-xl font-semibold">
          Privacy requests
        </h2>
        <Button
          variant="ghost"
          disabled={state.busy}
          onClick={() => void state.refresh()}
          aria-label="Refresh privacy requests"
        >
          <RefreshCw size={16} />
          Refresh
        </Button>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void state.load({ ...state.applied, page: 1, q, status });
        }}
        className="my-5 flex flex-wrap gap-3"
      >
        <label className="min-w-40 flex-1">
          <span className="sr-only">Search privacy requests</span>
          <input
            value={q}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={100}
            placeholder="Requester or request type"
          />
        </label>
        <label>
          <span className="sr-only">Privacy request status</span>
          <select value={status} onChange={(event) => setStatus(event.target.value)}>
            <option value="">All statuses</option>
            {['pending', 'fulfilled', 'rejected', 'cancelled'].map((value) => (
              <option key={value} value={value}>
                {value.charAt(0).toUpperCase() + value.slice(1)}
              </option>
            ))}
          </select>
        </label>
        <Button disabled={state.busy} variant="outline">
          <Search size={16} />
          Search
        </Button>
      </form>
      <QueueFeedback state={state} />
      <fieldset disabled={state.busy} className="min-w-0">
        {requests.map((request) => (
          <PrivacyReview key={request.id} request={request} onReviewed={state.refresh} />
        ))}
      </fieldset>
      {!state.busy && !requests.length && !state.error && (
        <p className="text-xs leading-6 text-stone-500">No privacy requests match this view.</p>
      )}
      <QueueControls state={state} label="Privacy requests" />
      <p className="mt-4 text-[11px] leading-6 text-stone-500">
        A request is not fulfilled automatically. Verify the requester, complete the documented
        export or deletion procedure, then record the outcome.
      </p>
    </section>
  );
}

function WaitlistQueue() {
  const state = useAdminQueue('waitlist');
  const [q, setQuery] = useState('');
  const entries = state.data?.queue === 'waitlist' ? state.data.items : [];
  return (
    <section className="panel p-6" aria-labelledby="waitlist-queue-title" aria-busy={state.busy}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="waitlist-queue-title" className="text-xl font-semibold">
          Waitlist
        </h2>
        <Button
          variant="ghost"
          disabled={state.busy}
          onClick={() => void state.refresh()}
          aria-label="Refresh waitlist"
        >
          <RefreshCw size={16} />
          Refresh
        </Button>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void state.load({ ...state.applied, page: 1, q });
        }}
        className="my-5 flex flex-wrap gap-3"
      >
        <label className="min-w-40 flex-1">
          <span className="sr-only">Search waitlist</span>
          <input
            value={q}
            onChange={(event) => setQuery(event.target.value)}
            maxLength={100}
            placeholder="Email, city or interest"
          />
        </label>
        <Button disabled={state.busy} variant="outline">
          <Search size={16} />
          Search
        </Button>
      </form>
      <QueueFeedback state={state} />
      {entries.map((entry) => (
        <div key={entry.id} className="border-t border-stone-100 py-3 text-xs">
          <p className="break-all font-semibold">{entry.email}</p>
          <p className="mt-2 text-stone-500">
            {entry.city} · {entry.interest} · {entry.vehicle}
          </p>
        </div>
      ))}
      {!state.busy && !entries.length && !state.error && (
        <p className="text-xs leading-6 text-stone-500">No waitlist entries match this view.</p>
      )}
      <QueueControls state={state} label="Waitlist" />
    </section>
  );
}

function ApplicationReview({
  application,
  onReviewed,
}: {
  application: HostApplication;
  onReviewed: () => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const mutation = useMutation();
  const details = application.details;
  const reviewIdentity = {
    id: application.id,
    expectedRevision: application.revision,
    expectedSubmissionVersion: application.submissionVersion,
  };
  const canReview = reviewApplicationSchema.safeParse({
    ...reviewIdentity,
    status: 'approved',
    reason: reason.trim(),
  }).success;
  async function review(status: 'approved' | 'rejected' | 'changes_requested') {
    if (!canReview) return;
    const result = await mutation.run(
      'review_application',
      { ...reviewIdentity, status, reason: reason.trim() },
      'Review recorded',
    );
    if (result !== undefined) await onReviewed();
  }
  return (
    <article className="rounded-xl border border-stone-200 p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold">{details.name || 'Untitled application'}</h3>
          <p className="mt-2 text-xs text-stone-500">
            {details.city} · {details.area} · {details.connector} · {details.power ?? '—'} kW
          </p>
        </div>
        <ApplicationBadge status={application.status} />
      </div>
      <p className="my-4 whitespace-pre-wrap text-xs leading-6 text-stone-600">
        {details.description || 'No description yet.'}
      </p>
      <dl className="grid gap-3 text-xs sm:grid-cols-2">
        <div>
          <dt className="text-stone-400">Access conditions</dt>
          <dd className="mt-1 leading-6">{details.access || 'Not supplied'}</dd>
        </div>
        <div>
          <dt className="text-stone-400">Authorisation declaration</dt>
          <dd className="mt-1">{details.authorized ? 'Attested by applicant' : 'Not attested'}</dd>
        </div>
        <div>
          <dt className="text-stone-400">Vehicle categories</dt>
          <dd className="mt-1">{details.vehicles?.join(', ') || 'Not supplied'}</dd>
        </div>
        <div>
          <dt className="text-stone-400">Weekly availability</dt>
          <dd className="mt-1">{details.schedules?.length ?? 0} open days · Asia/Kolkata</dd>
        </div>
      </dl>
      {details.photos?.length ? (
        <div className="my-4 grid grid-cols-3 gap-2">
          {details.photos.map((photo, index) =>
            photo.url ? (
              <a key={photo.key} href={photo.url} target="_blank" rel="noreferrer">
                <Image
                  unoptimized
                  width={360}
                  height={240}
                  src={photo.url}
                  alt={`Application facility photo ${index + 1}`}
                  className="h-24 w-full rounded-lg object-cover"
                />
              </a>
            ) : (
              <span key={photo.key} className="rounded-lg bg-stone-50 p-3 text-[10px]">
                Private photo {index + 1}
              </span>
            ),
          )}
        </div>
      ) : null}
      {application.reviewReason && (
        <p className="my-4 rounded-lg bg-stone-50 p-3 text-xs leading-6">
          Previous feedback: {application.reviewReason}
        </p>
      )}
      <PublicationControls application={application} administrator onRefresh={onReviewed} />
      {application.status === 'submitted' && (
        <div className="mt-4 border-t border-stone-100 pt-4">
          <label className="block">
            Review reason
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              minLength={10}
              maxLength={1500}
              placeholder="Explain the decision so the host knows what to do next."
              className="mt-2"
            />
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button disabled={mutation.busy || !canReview} onClick={() => void review('approved')}>
              Approve application
            </Button>
            <Button
              disabled={mutation.busy || !canReview}
              variant="outline"
              onClick={() => void review('changes_requested')}
            >
              Request changes
            </Button>
            <Button
              disabled={mutation.busy || !canReview}
              variant="danger"
              onClick={() => void review('rejected')}
            >
              Reject application
            </Button>
          </div>
        </div>
      )}
      <Feedback error={mutation.error} message={mutation.message} />
    </article>
  );
}

function PrivacyReview({
  request,
  onReviewed,
}: {
  request: NonNullable<Snapshot['prelaunch']>['privacyRequests'][number];
  onReviewed: () => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const mutation = useMutation();
  async function review(status: 'fulfilled' | 'rejected') {
    const result = await mutation.run(
      'review_privacy_request',
      { id: request.id, status, reason: reason.trim() },
      'Privacy request outcome recorded',
    );
    if (result !== undefined) await onReviewed();
  }
  return (
    <div className="border-t border-stone-100 py-4 text-xs">
      <p className="font-semibold capitalize">
        {request.kind} · {request.status}
      </p>
      <p className="mt-2 break-all text-[10px] text-stone-400">
        {request.userId} · {dateLabel(request.createdAt)}
      </p>
      {request.reason && <p className="mt-2 leading-6">Request: {request.reason}</p>}
      {request.resolution && (
        <p className="mt-2 leading-6 text-teal-900">Outcome: {request.resolution}</p>
      )}
      {request.status === 'pending' && (
        <>
          <label className="mt-3 block">
            Processing note
            <textarea
              className="mt-2"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              maxLength={1500}
              placeholder="Record the verification and action taken."
            />
          </label>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button
              variant="outline"
              disabled={mutation.busy || reason.trim().length < 10}
              onClick={() => void review('fulfilled')}
            >
              Mark fulfilled
            </Button>
            <Button
              variant="ghost"
              disabled={mutation.busy || reason.trim().length < 10}
              onClick={() => void review('rejected')}
            >
              Reject with reason
            </Button>
          </div>
        </>
      )}
      <Feedback error={mutation.error} message={mutation.message} />
    </div>
  );
}
