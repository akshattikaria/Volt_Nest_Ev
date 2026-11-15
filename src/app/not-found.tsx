import { SiteLink as Link } from '@/components/site-link';
import { Button } from '@/components/ui/button';
export default function NotFound() {
  return (
    <div className="page py-24 text-center">
      <p className="eyebrow">404 · Off the beaten path</p>
      <h1 className="my-5 section-title">This nest hasn’t been built yet.</h1>
      <Button asChild>
        <Link href="/explore">Find a charger</Link>
      </Button>
    </div>
  );
}
