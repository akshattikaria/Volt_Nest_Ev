import { publicMetadata } from '@/lib/site-metadata';
export function generateMetadata() {
  return publicMetadata(
    'How VoltNest works',
    'Learn about the commission-free EV charging marketplace being prepared for India.',
    '/how-it-works',
  );
}
export { HowItWorks as default } from '@/components/info';
