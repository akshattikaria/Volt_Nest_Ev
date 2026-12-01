import { publicMetadata } from '@/lib/site-metadata';
export function generateMetadata() {
  return publicMetadata(
    'How VoltNest works',
    'Follow the VoltNest driver-to-host demo from booking through simulated payment, check-in and receipt.',
    '/how-it-works',
  );
}
export { HowItWorks as default } from '@/components/info';
