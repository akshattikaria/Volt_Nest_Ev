import type { Metadata } from 'next';
import { SiteLink as Link } from '@/components/site-link';
import { redirect } from 'next/navigation';
import { AccountSettings } from '@/components/account';
import { getSnapshot } from '@/lib/server/repository';
export const metadata: Metadata = {
  title: 'Account settings',
  robots: { index: false, follow: false },
};
export default async function AccountPage() {
  const snapshot = await getSnapshot();
  if (snapshot.mode !== 'supabase')
    return (
      <div className="page max-w-2xl py-16">
        <span className="eyebrow">Your account</span>
        <h1 className="my-5 text-3xl font-semibold">
          Account settings require a Supabase account.
        </h1>
        <p className="text-sm leading-7 muted">
          {snapshot.mode === 'demo'
            ? 'Demonstration personas are fictional and do not create real accounts. Your simulated bookings remain available in the demo dashboard.'
            : 'This read-only preview keeps account registration closed. Explore the project walkthrough and charging guides.'}
        </p>
        <Link
          className="mt-6 inline-block text-sm text-teal-800 underline"
          href={snapshot.mode === 'demo' ? '/dashboard' : '/how-it-works'}
        >
          {snapshot.mode === 'demo' ? 'Back to the demo dashboard' : 'How VoltNest works'}
        </Link>
      </div>
    );
  if (!snapshot.user) redirect('/login?next=/account');
  if (!snapshot.prelaunch) throw new Error('Account information is unavailable');
  return <AccountSettings user={snapshot.user} dashboard={snapshot.prelaunch} />;
}
