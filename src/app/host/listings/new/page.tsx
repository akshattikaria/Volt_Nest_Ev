import { redirect } from 'next/navigation';
import { context } from '@/lib/server/context';
import { ListingForm } from '@/components/listing-form';
export default async function NewListing() {
  const c = await context();
  if (!c.user) redirect('/login?next=/host/listings/new');
  return <ListingForm mode={c.mode} />;
}
