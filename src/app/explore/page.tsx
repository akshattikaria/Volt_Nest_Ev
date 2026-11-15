import { Discovery } from '@/components/discovery';
import { getDiscoverySnapshot } from '@/lib/server/repository';
import { publicMetadata } from '@/lib/site-metadata';
export function generateMetadata() {
  return publicMetadata(
    'Explore charging spaces',
    'Browse host-declared charging information by city, connector and vehicle compatibility. Reservations remain closed in prelaunch.',
    '/explore',
  );
}
export default async function ExplorePage() {
  const s = await getDiscoverySnapshot();
  return (
    <Discovery
      listings={s.listings}
      demo={s.mode === 'demo'}
      user={s.user}
      serverSearch={s.mode === 'supabase'}
      savedIds={s.savedIds}
    />
  );
}
