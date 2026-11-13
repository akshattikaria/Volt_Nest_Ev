import { publicMetadata } from '@/lib/site-metadata';
import { GuideCards } from '@/components/guides';
export function generateMetadata() {
  return publicMetadata(
    'EV charging guides',
    'Practical guides to EV charging compatibility, host preparation, prices and planning in India.',
    '/guides',
  );
}
export default function GuidesPage() {
  return (
    <div className="page max-w-5xl">
      <span className="eyebrow">A little clarity goes a long way</span>
      <h1 className="my-5 text-4xl font-semibold md:text-5xl">
        Make your next charge
        <br />
        <span className="text-teal-700">a more informed one.</span>
      </h1>
      <p className="mb-9 max-w-2xl text-sm leading-7 muted">
        Useful starting points for drivers and future hosts. Read alongside your vehicle and charger
        manufacturer’s documentation.
      </p>
      <GuideCards />
    </div>
  );
}
