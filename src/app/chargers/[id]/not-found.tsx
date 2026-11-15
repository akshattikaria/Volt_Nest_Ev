import { SiteLink as Link } from '@/components/site-link';
import { Button } from '@/components/ui/button';

export default function ChargingSpaceUnavailable() {
  return (
    <div className="page py-24 text-center">
      <p className="eyebrow">Find another place to plug in</p>
      <h1 className="my-5 section-title">Charging space unavailable.</h1>
      <p className="mx-auto mb-6 max-w-lg text-sm leading-7 text-stone-600">
        This link does not lead to a currently published charging space. Explore the available
        spaces or return to your saved list.
      </p>
      <div className="flex flex-wrap justify-center gap-3">
        <Button asChild>
          <Link href="/explore">Explore charging spaces</Link>
        </Button>
        <Button asChild variant="outline">
          <Link href="/dashboard">Your saved spaces</Link>
        </Button>
      </div>
    </div>
  );
}
