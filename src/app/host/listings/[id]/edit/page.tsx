import { notFound, redirect } from 'next/navigation';
import { getSnapshot, getHostApplication } from '@/lib/server/repository';
import { context } from '@/lib/server/context';
import { ListingForm } from '@/components/listing-form';
export default async function EditListing({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await context();
  if (!c.user) redirect('/login');
  if (c.mode !== 'demo') {
    const application = await getHostApplication(id);
    if (!application || application.ownerId !== c.user.id) notFound();
    return <ListingForm application={application} mode={c.mode} />;
  }
  const s = await getSnapshot();
  const listing = s.listings.find((listing) => listing.id === id && listing.hostId === c.user?.id);
  if (!listing) notFound();
  return <ListingForm listing={listing} mode={s.mode} />;
}
