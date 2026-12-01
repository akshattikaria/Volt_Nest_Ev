import { publicMetadata } from '@/lib/site-metadata';
export function generateMetadata() {
  return publicMetadata(
    'Privacy and safety',
    'Understand demo workspaces, account data choices and listing privacy in the VoltNest portfolio project.',
    '/privacy',
  );
}
export { Privacy as default } from '@/components/info';
