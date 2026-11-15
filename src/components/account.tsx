'use client';

import { useEffect, useState } from 'react';
import { SiteLink as Link } from '@/components/site-link';
import Image from 'next/image';
import {
  ArrowDownToLine,
  ArrowLeft,
  CheckCircle2,
  Mail,
  ShieldCheck,
  UserRound,
} from 'lucide-react';
import { dateLabel, type User } from '@/lib/domain';
import { profileSchema, type PrelaunchDashboard } from '@/lib/prelaunch';
import { ActionButton, api, Feedback, useMutation } from './actions';
import { Button } from './ui/button';

export function AccountSettings({
  user,
  dashboard,
}: {
  user: User;
  dashboard: PrelaunchDashboard;
}) {
  const profile = dashboard.profile;
  const m = useMutation();
  const [validation, setValidation] = useState('');
  const [interest, setInterest] = useState(profile?.interest || 'driver');
  const [vehicle, setVehicle] = useState(
    profile?.vehicle === 'none' && profile.interest !== 'host' ? 'car' : profile?.vehicle || 'car',
  );
  return (
    <div className="page max-w-5xl space-y-8 py-10">
      <Link href="/dashboard" className="inline-flex items-center gap-2 text-xs text-teal-800">
        <ArrowLeft size={14} /> Back to your dashboard
      </Link>
      <header>
        <span className="eyebrow">Your place in the network</span>
        <h1 className="mt-3 text-4xl font-semibold">Account settings.</h1>
        <p className="mt-4 max-w-2xl text-sm leading-7 muted">
          Keep your preferences up to date and choose what you share. Real reservations have not
          opened yet.
        </p>
      </header>
      <div className="grid gap-6 md:grid-cols-[1.4fr_1fr]">
        <section className="panel p-6 sm:p-8" aria-labelledby="profile-title">
          <UserRound size={24} className="mb-4 text-teal-700" />
          <h2 id="profile-title" className="text-xl font-semibold">
            A little about you
          </h2>
          <form
            className="mt-6 space-y-5"
            onSubmit={async (e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const value = profileSchema.safeParse({
                name: form.get('name'),
                city: form.get('city'),
                interest: form.get('interest'),
                vehicle: form.get('vehicle'),
              });
              if (!value.success) {
                setValidation(value.error.issues.map((i) => i.message).join('. '));
                return;
              }
              setValidation('');
              await m.run('update_profile', value.data, 'Your profile has been updated');
            }}
          >
            <label className="block">
              Your name
              <input
                name="name"
                autoComplete="name"
                minLength={2}
                maxLength={80}
                required
                defaultValue={profile?.name || user.name}
                className="mt-2"
              />
            </label>
            <div>
              <span className="block text-xs font-semibold">Verified email</span>
              <p className="mt-2 break-all rounded-xl border border-stone-200 bg-stone-50 p-3 text-sm text-stone-600">
                {profile?.email || user.email}
              </p>
              <p className="mt-2 text-[11px] leading-5 muted">
                Your email comes from your signed-in account. It is never shown on a public charger
                listing.
              </p>
            </div>
            <label className="block">
              Your city
              <input
                name="city"
                autoComplete="address-level2"
                minLength={2}
                maxLength={80}
                required
                defaultValue={profile?.city || ''}
                className="mt-2"
                placeholder="e.g. Pune"
              />
            </label>
            <label className="block">
              I’m interested as
              <select
                name="interest"
                value={interest}
                onChange={(e) => {
                  const next = e.target.value as typeof interest;
                  setInterest(next);
                  if (next !== 'host' && vehicle === 'none') setVehicle('car');
                }}
                className="mt-2"
              >
                <option value="driver">An EV driver</option>
                <option value="host">A charger host</option>
                <option value="both">Both driver and host</option>
              </select>
            </label>
            <label className="block">
              Vehicle category
              <select
                name="vehicle"
                value={vehicle}
                onChange={(event) => setVehicle(event.target.value as typeof vehicle)}
                className="mt-2"
              >
                <option value="car">Electric car</option>
                <option value="two-wheeler">Electric two-wheeler</option>
                <option value="both">Both</option>
                <option value="none" disabled={interest !== 'host'}>
                  Host only · not applicable
                </option>
              </select>
            </label>
            <Button type="submit" disabled={m.busy}>
              {m.busy ? 'Saving…' : 'Save preferences'}
            </Button>
            <Feedback error={validation || m.error} message={m.message} />
          </form>
        </section>
        <div className="space-y-6">
          <section className="panel p-6" aria-labelledby="privacy-title">
            <ShieldCheck size={24} className="mb-4 text-teal-700" />
            <h2 id="privacy-title" className="text-xl font-semibold">
              Your information, your choice
            </h2>
            <p className="my-4 text-xs leading-6 muted">
              Download a copy of your account information or withdraw your launch-list consent.
              Withdrawing consent does not delete your account.
            </p>
            <a
              href="/api/account/export"
              download="voltnest-account.json"
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-stone-200 px-4 py-3 text-xs font-semibold text-teal-900 hover:bg-stone-50"
            >
              <ArrowDownToLine size={16} /> Download account information
            </a>
            <div className="mt-4">
              <ActionButton
                action="withdraw_waitlist"
                input={{}}
                variant="outline"
                confirm="Withdraw your consent to receive launch-list communications? Your account and host applications will remain available."
              >
                Withdraw launch-list consent
              </ActionButton>
            </div>
            <Link href="/privacy" className="mt-4 inline-block text-xs text-teal-800 underline">
              Read the privacy information
            </Link>
          </section>
          {user.role === 'admin' && (
            <section className="panel p-6">
              <h2 className="text-lg font-semibold">Administrator security</h2>
              <p className="my-3 text-xs leading-6 muted">
                Verify two-factor authentication before reviewing private applications or making
                administrative changes.
              </p>
              <Button asChild variant="outline">
                <Link href="/account/security">
                  <ShieldCheck size={16} /> Two-factor settings
                </Link>
              </Button>
            </section>
          )}
          <section
            className="rounded-2xl border border-red-100 bg-red-50/40 p-6"
            aria-labelledby="deletion-title"
          >
            <h2 id="deletion-title" className="text-lg font-semibold">
              Request account deletion
            </h2>
            <p className="my-4 text-xs leading-6 text-stone-600">
              This creates a request for the operator to review. Your account is not immediately
              deleted. Any retention requirements and the outcome will be recorded with your
              request.
            </p>
            <ActionButton
              action="privacy_request"
              input={{ kind: 'deletion' }}
              variant="danger"
              confirm="Submit an account deletion request for review? This does not immediately delete your account or information."
            >
              Request deletion
            </ActionButton>
          </section>
        </div>
      </div>
      <section className="panel p-6" aria-labelledby="requests-title">
        <h2 id="requests-title" className="text-lg font-semibold">
          Privacy requests
        </h2>
        {!dashboard.privacyRequests.length ? (
          <p className="mt-3 text-xs leading-6 muted">
            You have no privacy requests. Completed downloads are available immediately through the
            download button above.
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-stone-100">
            {dashboard.privacyRequests.map((request) => (
              <li
                key={request.id}
                className="flex flex-wrap items-center justify-between gap-3 py-4"
              >
                <div>
                  <p className="text-sm font-semibold">
                    {request.kind === 'deletion'
                      ? 'Account deletion'
                      : 'Account information export'}
                  </p>
                  <p className="mt-1 text-xs muted">Requested {dateLabel(request.createdAt)}</p>
                  {request.reason && (
                    <p className="mt-2 max-w-2xl text-xs leading-5 text-stone-600">
                      Your request: {request.reason}
                    </p>
                  )}
                  {request.resolution && (
                    <p className="mt-2 max-w-2xl text-xs leading-5 text-teal-900">
                      Operator outcome: {request.resolution}
                    </p>
                  )}
                </div>
                <span className="rounded-full bg-stone-100 px-3 py-1 text-xs capitalize text-stone-700">
                  {request.status}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

type Factor = { id: string; status: string; friendlyName?: string };
export function AdministratorSecurity() {
  const [factors, setFactors] = useState<Factor[]>([]),
    [level, setLevel] = useState('');
  const [enrollment, setEnrollment] = useState<{
    factorId: string;
    qrCode: string;
    secret: string;
  } | null>(null);
  const [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  async function refresh() {
    const response = await fetch('/api/account/mfa', { cache: 'no-store' });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Unable to load security settings');
    setFactors(data.factors || []);
    setLevel(data.level || 'aal1');
  }
  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await fetch('/api/account/mfa', { cache: 'no-store' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Unable to load security settings');
        if (active) {
          setFactors(data.factors || []);
          setLevel(data.level || 'aal1');
        }
      } catch (e) {
        if (active) setError((e as Error).message);
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);
  const verified = factors.filter((f) => f.status === 'verified');
  const qr = enrollment?.qrCode.startsWith('data:image/')
    ? enrollment.qrCode
    : enrollment
      ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(enrollment.qrCode)}`
      : '';
  return (
    <div className="page max-w-2xl py-12">
      <Link href="/account" className="inline-flex items-center gap-2 text-xs text-teal-800">
        <ArrowLeft size={14} /> Account settings
      </Link>
      <section className="panel mt-7 p-6 sm:p-8">
        <ShieldCheck size={30} className="mb-5 text-teal-700" />
        <span className="eyebrow">Administrator access</span>
        <h1 className="mt-3 text-3xl font-semibold">One more layer of security.</h1>
        <p className="my-5 text-sm leading-7 muted">
          Use an authenticator app to protect private host applications and administrative changes.
          Verification applies to this signed-in session.
        </p>
        {loading ? (
          <p role="status" className="text-sm muted">
            Loading security settings…
          </p>
        ) : level === 'aal2' ? (
          <div className="rounded-xl bg-teal-50 p-5 text-teal-900">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <CheckCircle2 size={20} /> Two-factor authentication verified
            </p>
            <p className="mt-3 text-xs leading-6">
              You can continue to the administration dashboard.
            </p>
            <Button asChild className="mt-4">
              <Link href="/admin">Open administration</Link>
            </Button>
          </div>
        ) : (
          <>
            {!verified.length && !enrollment && (
              <Button
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  setError('');
                  try {
                    setEnrollment(await api('account/mfa/enroll', {}));
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {busy ? 'Preparing…' : 'Set up authenticator'}
              </Button>
            )}
            {enrollment && (
              <div className="my-6 rounded-xl border border-stone-200 p-5">
                <h2 className="text-lg font-semibold">Connect your authenticator</h2>
                <p className="my-3 text-xs leading-6 muted">
                  Scan this code with your authenticator app, then enter its current six-digit code
                  below. Keep the setup key private.
                </p>
                <Image
                  src={qr}
                  alt="Authenticator setup QR code"
                  unoptimized
                  width={220}
                  height={220}
                  className="mx-auto rounded-lg bg-white p-3"
                />
                <details className="mt-4 text-xs">
                  <summary className="cursor-pointer text-teal-800 underline">
                    Enter a setup key instead
                  </summary>
                  <p className="mt-3 break-all rounded-lg bg-stone-50 p-3 font-mono">
                    {enrollment.secret}
                  </p>
                </details>
              </div>
            )}
            {(verified.length > 0 || enrollment) && (
              <form
                className="mt-6 space-y-4"
                onSubmit={async (e) => {
                  e.preventDefault();
                  const form = new FormData(e.currentTarget);
                  setBusy(true);
                  setError('');
                  setMessage('');
                  try {
                    const result = await api('account/mfa/verify', {
                      factorId: enrollment?.factorId || form.get('factorId'),
                      code: form.get('code'),
                    });
                    setEnrollment(null);
                    setMessage(result.message);
                    await refresh();
                  } catch (e) {
                    setError((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                {!enrollment && (
                  <label className="block">
                    Authenticator
                    <select name="factorId" className="mt-2">
                      {verified.map((factor, index) => (
                        <option value={factor.id} key={factor.id}>
                          {factor.friendlyName || `Authenticator ${index + 1}`}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="block">
                  Six-digit authentication code
                  <input
                    name="code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]{6}"
                    minLength={6}
                    maxLength={6}
                    required
                    placeholder="000000"
                    className="mt-2 font-mono tracking-widest"
                  />
                </label>
                <Button disabled={busy} type="submit">
                  {busy ? 'Verifying…' : 'Verify authentication code'}
                </Button>
              </form>
            )}
          </>
        )}
        <Feedback error={error} message={message} />
        <p className="mt-6 flex items-start gap-2 text-[11px] leading-5 muted">
          <Mail size={15} className="mt-0.5 shrink-0" /> If you lose your authenticator, contact the
          deployment operator through your established administrative support process. No recovery
          bypass is available here.
        </p>
      </section>
    </div>
  );
}
