import { publicMetadata } from '@/lib/site-metadata';
export function generateMetadata() {
  return publicMetadata(
    'Contact',
    'Contact information and prelaunch support for VoltNest.',
    '/contact',
  );
}
export { Contact as default } from '@/components/info';
