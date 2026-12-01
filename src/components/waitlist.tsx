'use client';
import { useState } from 'react';
import { SiteLink as Link } from '@/components/site-link';
import { ArrowRight, CheckCircle2, Leaf } from 'lucide-react';
import { waitlistSchema } from '@/lib/domain';
import { Button } from './ui/button';
import { Feedback, useMutation } from './actions';
import { Captcha } from './captcha';
export function WaitlistForm({
  mode = 'demo',
  canSubmit = true,
}: {
  mode?: string;
  canSubmit?: boolean;
}) {
  const m = useMutation();
  const [error, setError] = useState(''),
    [done, setDone] = useState(false),
    [captchaToken, setCaptchaToken] = useState(''),
    [attempt, setAttempt] = useState(0);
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
          Explore the marketplace interest form as a driver, a host, or both. Use fictional details
          when trying the portfolio demo.
        </p>
        <div className="mt-8 rounded-2xl bg-[#eaf0df] p-5 text-xs leading-6 text-teal-900">
          <Leaf size={22} className="mb-3" />
          {mode === 'demo'
            ? 'This is a fictional demonstration. Submissions are isolated test data and no launch emails are sent.'
            : 'This portfolio project demonstrates consent, validation and account privacy controls. Submissions create no charging reservation.'}
        </div>
      </div>
      <section className="panel p-7">
        {!canSubmit || mode === 'preview' ? (
          <div className="space-y-4 py-8">
            <h2 className="text-2xl font-semibold">Interest form unavailable in this preview.</h2>
            <p className="text-sm leading-7 muted">
              This read-only preview keeps submissions closed. Explore the charging guides or try
              the interactive demo in a development workspace.
            </p>
            <Link href="/guides" className="text-sm text-teal-800 underline">
              Explore our charging guides
            </Link>
          </div>
        ) : done ? (
          <div className="py-8 text-center">
            <CheckCircle2 size={42} className="mx-auto mb-5 text-teal-700" />
            <h2 className="text-2xl font-semibold">You’re in good company.</h2>
            <p className="my-4 text-sm leading-6 muted">
              {mode === 'demo'
                ? 'Your test submission is saved in the demo. No real launch emails will be sent.'
                : 'Your interest is recorded. Thank you for helping us shape VoltNest.'}
            </p>
            <Button asChild variant="outline">
              <Link href="/explore">
                {mode === 'demo' ? 'Explore the demo' : 'Explore VoltNest'}
              </Link>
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
              const result = await m.run(
                'waitlist',
                { ...v.data, captchaToken },
                'Your interest is recorded',
              );
              if (result) setDone(true);
              setCaptchaToken('');
              setAttempt((v) => v + 1);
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
              <input type="checkbox" name="consent" required className="mt-1 shrink-0" />
              {mode === 'demo'
                ? 'I understand that fictional details entered here are stored in my temporary demo workspace.'
                : 'I consent to storing these details for this interest-form demonstration. I can request removal through verified account privacy controls.'}{' '}
              Read our privacy information below.
            </label>
            {mode === 'supabase' && <Captcha key={attempt} onToken={setCaptchaToken} />}
            <Button className="w-full" disabled={m.busy}>
              Join the waitlist <ArrowRight size={16} />
            </Button>
            <Feedback error={error || m.error} />
            <p className="text-[10px] leading-5 muted">
              No spam, no payment, no commitment. Duplicate emails are handled quietly.{' '}
              <Link href="/privacy" className="underline">
                Privacy information
              </Link>
              .{' '}
              {mode === 'demo'
                ? 'Demo submissions are test data and will not receive launch emails.'
                : 'You can withdraw consent from account settings after verifying the same email address.'}
            </p>
          </form>
        )}
      </section>
    </div>
  );
}
