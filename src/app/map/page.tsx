import { Discovery } from '@/components/discovery';
import { publicMetadata } from '@/lib/site-metadata';
import { getSnapshot } from '@/lib/server/repository';
export function generateMetadata() {
  return publicMetadata(
    'Charger map',
    'Explore approximate host-declared locations. Listing approval is not physical charger verification.',
    '/map',
  );
}
export default async function MapPage() {
  const s = await getSnapshot();
  return (
    <Discovery
      mapOnly
      listings={s.listings}
      demo={s.mode === 'demo'}
      user={s.user}
      serverSearch={s.mode === 'supabase'}
      savedIds={s.prelaunch?.savedIds}
    />
  );
}
