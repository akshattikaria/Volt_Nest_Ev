import { publicMetadata } from '@/lib/site-metadata';
export function generateMetadata() {
  return publicMetadata(
    'Frequently asked questions',
    'Answers about the VoltNest portfolio demo, simulated bookings, host applications and charging compatibility.',
    '/faq',
  );
}
export { FAQ as default } from '@/components/info';
