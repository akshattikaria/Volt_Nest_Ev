import { publicMetadata } from '@/lib/site-metadata';
export function generateMetadata() {
  return publicMetadata(
    'Contact',
    'Project information and contact details for the VoltNest portfolio demonstration.',
    '/contact',
  );
}
export { Contact as default } from '@/components/info';
