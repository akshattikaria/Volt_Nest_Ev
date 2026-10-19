'use client';
import { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, CheckCircle2, Leaf } from 'lucide-react';
import { waitlistSchema } from '@/lib/domain';
import { Button } from './ui/button';
import { Feedback, useMutation } from './actions';
export function WaitlistForm() {
  const m = useMutation();
  const [error, setError] = useState(''),
    [done, setDone] = useState(false);
  return (
    <div className="page grid max-w-5xl items-center gap-12 py-12 md:grid-cols-2">
      <div>
        <span className="eyebrow">Small spaces. Big possibilities.</span>
        <h1 className="my-5 text-4xl font-semibold leading-tight">
          Be part of the
          <br />
          <span className="text-teal-700">next good thing.</span>
        </h1>
        <p className="text-sm leading-7 muted">
          We’re bringing neighbourhood charging a little closer. Join our prelaunch list as a
          driver, a host, or both.
        </p>
        <div className="mt-8 rounded-2xl bg-[#eaf0df] p-5 text-xs leading-6 text-teal-900">
          <Leaf size={22} className="mb-3" />
          We’re a student-built startup experiment. This demo can stay online while we study,
          listen, and plan. Joining is free and creates no booking or financial obligation.
        </div>
      </div>
      <section className="panel p-7">
        {done ? (
          <div className="py-8 text-center">
            <CheckCircle2 size={42} className="mx-auto mb-5 text-teal-700" />
            <h2 className="text-2xl font-semibold">You’re in good company.</h2>
            <p className="my-4 text-sm leading-6 muted">
              You’re on the list. We’ll reach out when there’s news about your city.
            </p>
            <Button asChild variant="outline">
              <Link href="/explore">Explore the demo</Link>
            </Button>
          </div>
        ) : (
          <form
            className="space-y-4"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget),
                value = {
                  email: String(f.get('email')).trim(),
                  city: f.get('city'),
                  interest: f.get('interest'),
                  vehicle: f.get('vehicle'),
                  consent: f.has('consent'),
                  website: f.get('website'),
                };
              const v = waitlistSchema.safeParse(value);
              if (!v.success) {
                setError(v.error.issues.map((i) => i.message).join('. '));
                return;
              }
              setError('');
              const result = await m.run('waitlist', v.data, 'You’re on the list');
              if (result) setDone(true);
            }}
          >
            <h2 className="mb-5 text-2xl font-semibold">A place on the list.</h2>
            <label className="block">
              Email
              <input
                name="email"
                type="email"
                required
                maxLength={254}
                autoComplete="email"
                className="mt-2"
                placeholder="you@example.com"
              />
            </label>
            <label className="block">
              Your city
              <input
                name="city"
                required
                minLength={2}
                maxLength={80}
                className="mt-2"
                placeholder="e.g. Pune"
              />
            </label>
            <label className="block">
              I’m interested as
              <select name="interest" className="mt-2">
                <option value="driver">An EV driver</option>
                <option value="host">A charger host</option>
                <option value="both">Both driver and host</option>
              </select>
            </label>
            <label className="block">
              Vehicle category
              <select name="vehicle" className="mt-2">
                <option value="car">Electric car</option>
                <option value="two-wheeler">Electric two-wheeler</option>
                <option value="both">Both</option>
                <option value="none">Host only · not applicable</option>
              </select>
            </label>
            <div className="hidden" aria-hidden="true">
              <label>
                Website
                <input name="website" tabIndex={-1} autoComplete="off" />
              </label>
            </div>
            <label className="flex items-start gap-3 text-[11px] font-normal leading-6 text-stone-500">
              <input type="checkbox" name="consent" required className="mt-1 shrink-0" />I consent
              to VoltNest storing these details and contacting me about launch and relevant
              research. I can request removal. Read our privacy information below.
            </label>
            <Button className="w-full" disabled={m.busy}>
              Join the waitlist <ArrowRight size={16} />
            </Button>
            <Feedback error={error || m.error} />
            <p className="text-[10px] leading-5 muted">
              No spam, no payment, no commitment. Duplicate emails are handled quietly.{' '}
              <Link href="/privacy" className="underline">
                Privacy information
              </Link>
              . In demo mode, submissions are local test data and will not receive launch emails.
            </p>
          </form>
        )}
      </section>
    </div>
  );
}
