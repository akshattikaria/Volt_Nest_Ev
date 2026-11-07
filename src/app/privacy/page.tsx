import { publicMetadata } from '@/lib/site-metadata';
export function generateMetadata() {
  return publicMetadata(
    'Privacy and safety',
    'Understand prelaunch data choices, residential privacy and independent facility responsibility.',
    '/privacy',
  );
}
export { Privacy as default } from '@/components/info';
