'use client';
import { useState, useSyncExternalStore } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { SiteLink as Link } from '@/components/site-link';
import { ArrowRight, Car, Leaf, PlugZap, ShieldCheck } from 'lucide-react';
import { Button } from './ui/button';
import { api, Feedback } from './actions';
import { Captcha } from './captcha';
import { safeDestination } from '@/lib/prelaunch';
const subscribe = () => () => {};
export function AuthForm({
  mode,
  register = false,
  allowDemoAdmin = false,
  intent,
}: {
  mode: string;
  register?: boolean;
  allowDemoAdmin?: boolean;
  intent?: 'recover' | 'reset';
}) {
  const router = useRouter(),
    params = useSearchParams();
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(
      mode === 'supabase' && params.get('error') === 'confirmation'
        ? 'This account link could not be verified. Request a new link using this browser.'
        : '',
    ),
    [message, setMessage] = useState(''),
    [captchaToken, setCaptchaToken] = useState(''),
    [captchaAttempt, setCaptchaAttempt] = useState(0);
  // Server-rendered buttons are visible before they respond. Keep them disabled until then,
  // so an early click is not silently lost.
  const ready = useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
  const next = params.get('next');
  const destination = safeDestination(next);
  async function demo(role: string) {
    setBusy(true);
    setError('');
    try {
      await api('demo', { role });
      router.push(
        next ? destination : role === 'host' ? '/host' : role === 'admin' ? '/admin' : '/dashboard',
      );
      router.refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="page grid max-w-5xl items-center gap-10 py-12 md:grid-cols-2">
      <div>
        <span className="eyebrow">A little more connected</span>
        <h1 className="my-5 text-4xl font-semibold leading-tight">
          Good energy.
          <br />
          <span className="text-teal-700">Better together.</span>
        </h1>
        <p className="max-w-sm text-sm leading-7 text-stone-500">
          Explore charger discovery, booking simulation, and host workflows in this portfolio
          project.
        </p>
        <div className="mt-8 inline-flex items-center gap-2 text-xs text-teal-800">
          <Leaf size={16} />
          An EV-charging marketplace engineering project.
        </div>
      </div>
      <section className="panel p-7">
        <h2 className="text-2xl font-semibold">
          {mode === 'demo'
            ? 'Take VoltNest for a spin.'
            : intent === 'recover'
              ? 'Forgot your password?'
              : intent === 'reset'
                ? 'Choose a new password.'
                : register
                  ? 'Find your place in the network.'
                  : 'Welcome back.'}
        </h2>
        <p className="my-4 text-xs leading-6 text-stone-500">
          {mode === 'demo'
            ? 'Choose a role to explore. Your demo workspace is private to this browser. Switch roles to manage the same bookings. No email or password needed.'
            : mode === 'preview'
              ? 'This preview presents the project without collecting account information.'
              : 'One account lets you drive and host. Admin access is granted separately by an operator.'}
        </p>
        {mode === 'preview' ? (
          <div className="space-y-4 rounded-xl bg-teal-50 p-5">
            <h3 className="font-semibold text-teal-900">Accounts are disabled in this preview.</h3>
            <p className="text-sm leading-6 muted">
              Use the interactive demo to explore fictional driver and host workflows. This preview
              accepts no registrations.
            </p>
            <Link href="/how-it-works" className="text-sm text-teal-800 underline">
              Read the demo walkthrough
            </Link>
          </div>
        ) : mode === 'demo' ? (
          <div className="space-y-3">
            {[
              [Car, 'driver', 'Continue as driver', 'Discover spaces and book a simulated charge.'],
              [
                PlugZap,
                'host',
                'Continue as host',
                'Manage listings, requests, and charging sessions.',
              ],
              [
                ShieldCheck,
                'admin',
                'Continue as administrator',
                'Review listings and inspect simulated transactions.',
              ],
            ]
              .filter(([, role]) => role !== 'admin' || allowDemoAdmin)
              .map(([Icon, role, title, desc]) => {
                const I = Icon as typeof Car;
                return (
                  <button
                    key={String(role)}
                    disabled={busy || !ready}
                    onClick={() => void demo(String(role))}
                    className="flex w-full items-center gap-4 rounded-xl border border-stone-200 p-4 text-left transition hover:border-teal-700 hover:bg-teal-50/40 disabled:opacity-50"
                  >
                    <span className="rounded-lg bg-[#edf3e6] p-3 text-teal-800">
                      <I size={19} />
                    </span>
                    <span className="flex-1">
                      <span className="block text-sm font-semibold">{String(title)}</span>
                      <span className="mt-1 block text-[10px] leading-5 muted">{String(desc)}</span>
                    </span>
                    <ArrowRight size={15} />
                  </button>
                );
              })}
            <p className="pt-3 text-[10px] leading-5 muted">
              Test data only. Your browser workspace is isolated from other visitors. Signing out
              starts a fresh workspace next time. Administrator tools are restricted to private
              development environments.
            </p>
          </div>
        ) : (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setBusy(true);
              setError('');
              const data = new FormData(e.currentTarget);
              try {
                const endpoint =
                  intent === 'recover'
                    ? 'auth/recover'
                    : intent === 'reset'
                      ? 'auth/reset'
                      : 'auth';
                const r = await api(endpoint, {
                  email: data.get('email'),
                  password: data.get('password'),
                  name: register ? data.get('name') : undefined,
                  captchaToken,
                  register,
                });
                setMessage(r.message);
                if (!register && !intent) window.location.assign(destination);
              } catch (err) {
                setError((err as Error).message);
              } finally {
                setBusy(false);
                setCaptchaToken('');
                setCaptchaAttempt((v) => v + 1);
              }
            }}
            className="space-y-4"
          >
            {register && (
              <label className="block">
                Your name
                <input
                  name="name"
                  minLength={2}
                  maxLength={80}
                  autoComplete="name"
                  required
                  className="mt-2"
                />
              </label>
            )}
            {intent !== 'reset' && (
              <label className="block">
                Email
                <input name="email" type="email" required autoComplete="email" className="mt-2" />
              </label>
            )}
            {intent !== 'recover' && (
              <label className="block">
                Password
                <input
                  name="password"
                  type="password"
                  minLength={10}
                  maxLength={128}
                  required
                  autoComplete={
                    register || intent === 'reset' ? 'new-password' : 'current-password'
                  }
                  className="mt-2"
                />
              </label>
            )}
            {intent !== 'reset' && <Captcha key={captchaAttempt} onToken={setCaptchaToken} />}
            <Button disabled={busy || !ready} className="w-full">
              {intent === 'recover'
                ? 'Send recovery link'
                : intent === 'reset'
                  ? 'Update password'
                  : register
                    ? 'Create account'
                    : 'Sign in'}
              <ArrowRight size={15} />
            </Button>
            <p className="text-xs muted">
              {register ? 'Already have an account?' : 'New to VoltNest?'}{' '}
              <Link href={register ? '/login' : '/register'} className="text-teal-700 underline">
                {register ? 'Sign in' : 'Register'}
              </Link>
            </p>
            {!register && !intent && (
              <Link href="/forgot-password" className="block text-xs text-teal-800 underline">
                Forgot password?
              </Link>
            )}
            {register && (
              <p className="text-xs muted">
                Already registered but missing your confirmation? Enter your email, complete the
                security check, then{' '}
                <button
                  type="button"
                  disabled={busy}
                  className="underline"
                  onClick={async (e) => {
                    const form = e.currentTarget.closest('form');
                    const email = new FormData(form!).get('email');
                    setBusy(true);
                    setError('');
                    try {
                      const r = await api('auth/resend', { email, captchaToken });
                      setMessage(r.message);
                    } catch (error) {
                      setError((error as Error).message);
                    } finally {
                      setBusy(false);
                      setCaptchaToken('');
                      setCaptchaAttempt((v) => v + 1);
                    }
                  }}
                >
                  resend confirmation
                </button>
                .
              </p>
            )}
          </form>
        )}
        <Feedback
          error={
            error ||
            (params.get('error') === 'confirmation'
              ? 'That confirmation link expired or could not be verified. Request a new link from registration.'
              : '')
          }
          message={message}
        />
      </section>
    </div>
  );
}
