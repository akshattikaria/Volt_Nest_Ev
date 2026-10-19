import { Discovery } from '@/components/discovery';
import { getSnapshot } from '@/lib/server/repository';
export default async function Home() {
  const s = await getSnapshot();
  return <Discovery listings={s.listings} demo={s.mode === 'demo'} />;
}
