import { notFound, redirect } from 'next/navigation';
import { getSnapshot } from '@/lib/server/repository';
import { ListingForm } from '@/components/listing-form';
export default async function EditListing({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params,
    s = await getSnapshot();
  if (!s.user) redirect('/login');
  const l = s.listings.find((l) => l.id === id && l.hostId === s.user?.id);
  if (!l) notFound();
  return <ListingForm listing={l} mode={s.mode} />;
}
