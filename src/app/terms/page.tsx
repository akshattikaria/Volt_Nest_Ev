import { publicMetadata } from '@/lib/site-metadata';
export function generateMetadata() {
  return publicMetadata(
    'Prelaunch terms',
    'Read the current prelaunch terms and independent host responsibilities.',
    '/terms',
  );
}
export { Terms as default } from '@/components/info';
