import { Discovery } from '@/components/discovery';
import { getSnapshot } from '@/lib/server/repository';
export default async function MapPage() {
  const s = await getSnapshot();
  return <Discovery mapOnly listings={s.listings} demo={s.mode === 'demo'} />;
}
