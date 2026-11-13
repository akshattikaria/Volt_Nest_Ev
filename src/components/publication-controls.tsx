'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw } from 'lucide-react';
import { dateLabel } from '@/lib/domain';
import { publicationStateSchema, type HostApplication } from '@/lib/prelaunch';
import { ActionButton } from './actions';
import { Button } from './ui/button';

export function PublicationControls({
  application,
  administrator = false,
  onRefresh,
}: {
  application: HostApplication;
  administrator?: boolean;
  onRefresh?: () => Promise<void>;
}) {
  const router = useRouter();
  const [reason, setReason] = useState('');
  const [refreshing, startRefresh] = useTransition();
  const parsed = publicationStateSchema.safeParse(application.publication);
  const publication = parsed.success ? parsed.data : null;
  const label = administrator ? 'Listing moderation' : 'Listing publication';
  function refresh() {
    startRefresh(async () => {
      if (onRefresh) await onRefresh();
      else router.refresh();
    });
  }
  function updated() {
    setReason('');
    // ActionButton refreshes the host's server props. Administrative queues keep
    // their own applied query, so reload that queue explicitly after a change.
    if (onRefresh) void onRefresh();
  }
  if (!application.listingId) return null;
  if (!publication)
    return (
      <section aria-label={label} className="my-5 rounded-xl border border-stone-200 p-4">
        <h3 className="text-sm font-semibold">{label}</h3>
        <p className="my-3 text-xs leading-6 text-stone-600">
          Publication status could not be loaded. Refresh before changing this listing.
        </p>
        <Button variant="outline" disabled={refreshing} onClick={refresh}>
          <RefreshCw size={14} />
          Refresh listing status
        </Button>
      </section>
    );
  const visible =
    publication.publicVisible &&
    application.status === 'approved' &&
    !publication.hostPaused &&
    !publication.adminSuspended;
  const resumeAllowed = application.status === 'approved' && !publication.adminSuspended;
  return (
    <section
      aria-label={label}
      className="my-5 rounded-xl border border-stone-200 bg-stone-50/60 p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <h3 className="text-sm font-semibold">{label}</h3>
        <span className={`badge ${visible ? '!bg-teal-50 !text-teal-900' : ''}`}>
          {visible ? 'Visible in Explore' : 'Hidden from Explore'}
        </span>
      </div>
      <div className="my-3 flex flex-wrap gap-2 text-[11px] text-stone-600">
        {publication.hostPaused && <span className="badge">Host paused</span>}
        {publication.adminSuspended && (
          <span className="badge !bg-amber-50 !text-amber-900">Administrator suspended</span>
        )}
        {application.status !== 'approved' && (
          <span className="badge">Application needs approval</span>
        )}
      </div>
      {publication.moderationReason && (
        <div className="my-3 rounded-lg border border-amber-100 bg-amber-50 p-3">
          <p className="text-xs font-semibold text-amber-950">Latest moderation note</p>
          <p className="mt-1 whitespace-pre-wrap text-xs leading-6 text-amber-900">
            {publication.moderationReason}
          </p>
        </div>
      )}
      <p className="my-3 text-xs leading-6 text-stone-600">
        {administrator
          ? 'Suspension hides the listing independently of application review. Reinstating it preserves any host pause and still requires an approved application.'
          : publication.adminSuspended
            ? 'An administrator has suspended this listing. You can edit and resubmit your application, but only an administrator can lift the suspension.'
            : 'Pause publication whenever you need a break. This hides the listing from Explore and public charger pages without changing your approved details.'}
      </p>
      {administrator ? (
        <>
          <label className="block text-xs">
            Listing moderation reason
            <textarea
              value={reason}
              onChange={(event) => setReason(event.target.value)}
              minLength={10}
              maxLength={1500}
              className="mt-2"
              placeholder="Explain the action to the host. This note stays private to the host and administrators."
            />
          </label>
          <div className="mt-3">
            <ActionButton
              action="moderate_publication"
              input={{
                id: application.id,
                suspended: !publication.adminSuspended,
                reason: reason.trim(),
                expectedVersion: publication.version,
              }}
              variant={publication.adminSuspended ? 'outline' : 'danger'}
              disabled={refreshing || reason.trim().length < 10}
              confirm={
                publication.adminSuspended
                  ? 'Lift this listing’s administrator suspension? Host pauses and application approval requirements will still apply. Reservations remain closed.'
                  : 'Suspend publication of this listing? It will be hidden from Explore and public pages. The host will see your reason.'
              }
              onSuccess={updated}
            >
              {publication.adminSuspended ? 'Reinstate listing' : 'Suspend listing'}
            </ActionButton>
          </div>
        </>
      ) : (
        <ActionButton
          action="set_publication"
          input={{
            id: application.id,
            paused: !publication.hostPaused,
            expectedVersion: publication.version,
          }}
          variant="outline"
          disabled={refreshing || (publication.hostPaused && !resumeAllowed)}
          confirm={
            publication.hostPaused
              ? 'Show your approved listing in Explore again? Reservations and charging payments remain closed.'
              : 'Hide this listing from Explore and public charger pages? Saved bookmarks may become unavailable. You can resume after approval unless an administrator has suspended publication.'
          }
          onSuccess={updated}
        >
          {publication.hostPaused ? 'Resume listing' : 'Pause listing'}
        </ActionButton>
      )}
      {!administrator && publication.hostPaused && !resumeAllowed && (
        <p className="mt-3 text-xs leading-6 text-stone-600">
          Resume becomes available after the application is approved and any administrator
          suspension has been lifted.
        </p>
      )}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[10px] text-stone-500">
          Updated {dateLabel(publication.updatedAt)} · Reservations remain closed.
        </p>
        <Button variant="ghost" disabled={refreshing} onClick={refresh}>
          <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
          Refresh listing status
        </Button>
      </div>
    </section>
  );
}
