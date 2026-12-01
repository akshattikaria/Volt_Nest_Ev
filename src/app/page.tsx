import { SiteLink as Link } from '@/components/site-link';
import { Discovery } from '@/components/discovery';
import { getDiscoverySnapshot } from '@/lib/server/repository';
import { AdBanner } from '@/components/advertising';
import { GuideCards } from '@/components/guides';
import { publicMetadata } from '@/lib/site-metadata';
export function generateMetadata() {
  return publicMetadata(
    'EV charging marketplace demo',
    'An EV charging marketplace portfolio project with fictional chargers, simulated bookings, and driver and host workflows.',
    '/',
  );
}
export default async function Home() {
  const s = await getDiscoverySnapshot();
  return (
    <>
      <Discovery
        listings={s.listings}
        demo={s.mode === 'demo'}
        user={s.user}
        serverSearch={s.mode === 'supabase'}
        savedIds={s.savedIds}
      />
      <section className="page !pt-0 max-w-5xl">
        <div className="mb-7 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Start with a little knowledge</p>
            <h2 className="mt-3 text-3xl font-semibold">A more informed way to charge.</h2>
          </div>
          <Link
            href="/guides"
            className="text-sm font-semibold text-teal-800 underline underline-offset-4"
          >
            All charging guides
          </Link>
        </div>
        <p className="mb-7 max-w-2xl text-sm leading-7 muted">
          Matching a connector is only the beginning. Explore practical guides to vehicle
          compatibility, access, realistic pricing and responsible hosting before using a charging
          facility.
        </p>
        <GuideCards compact />
        <AdBanner placement="home" />
      </section>
    </>
  );
}
