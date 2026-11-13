import { cookies } from 'next/headers';
import { advertisingConfiguration } from '@/lib/config';
import { context } from '@/lib/server/context';
import { AdSlot, AdvertisingPreferences } from './advertising-client';
export async function AdBanner({ placement }: { placement: 'home' | 'guide' }) {
  const config = advertisingConfiguration();
  if (!config.enabled || (await context()).user) return null;
  const allowed = (await cookies()).get('vn_ads')?.value === 'v1:granted';
  return <AdSlot publisher={config.publisher} slot={config.slots[placement]} allowed={allowed} />;
}
export async function AdvertisingChoices() {
  if (!advertisingConfiguration().enabled) return null;
  return (
    <AdvertisingPreferences allowed={(await cookies()).get('vn_ads')?.value === 'v1:granted'} />
  );
}
