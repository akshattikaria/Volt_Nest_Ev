import { publicMetadata } from '@/lib/site-metadata';
export function generateMetadata() {
  return publicMetadata(
    'Demo terms',
    'Read the terms for exploring the VoltNest portfolio demonstration.',
    '/terms',
  );
}
export { Terms as default } from '@/components/info';
