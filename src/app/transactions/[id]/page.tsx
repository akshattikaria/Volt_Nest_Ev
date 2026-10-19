import { notFound, redirect } from 'next/navigation';
import { getSnapshot } from '@/lib/server/repository';
import { BookingDetail } from '@/components/booking';
export default async function TransactionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params,
    s = await getSnapshot();
  if (!s.user) redirect('/login');
  const b = s.bookings.find((b) => b.id === id),
    l = s.listings.find((l) => l.id === b?.listingId);
  if (!b || !l) notFound();
  return <BookingDetail snapshot={s} booking={b} listing={l} receipt />;
}
