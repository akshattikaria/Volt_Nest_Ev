import type { Metadata } from 'next';
import './globals.css';
import 'leaflet/dist/leaflet.css';
import { Shell } from '@/components/shell';
import { context } from '@/lib/server/context';
import { demoAdminAllowed } from '@/lib/server/demo-security';
import { publicSiteConfig, resolveRuntime } from '@/lib/config';
import { canIndexPublicSite } from '@/lib/site-metadata';
import { AdvertisingChoices } from '@/components/advertising';
export function generateMetadata(): Metadata {
  const demo = resolveRuntime() === 'demo',
    index = canIndexPublicSite();
  return {
    title: { default: 'VoltNest · Good energy. Shared.', template: '%s · VoltNest' },
    description: demo
      ? 'Explore fictional EV chargers and simulated booking journeys in the VoltNest development demo.'
      : 'A commission-free peer-to-peer EV charging marketplace being prepared for India. Discover charging guides and help build the host network.',
    ...(publicSiteConfig.canonicalOrigin
      ? { metadataBase: new URL(publicSiteConfig.canonicalOrigin) }
      : {}),
    applicationName: 'VoltNest',
    robots: { index, follow: index },
    openGraph: {
      siteName: 'VoltNest',
      locale: 'en_IN',
      type: 'website',
      title: 'VoltNest · Good energy. Shared.',
      description: 'A commission-free charging network, built around independent hosts.',
    },
  };
}
export const dynamic = 'force-dynamic';
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const c = await context();
  return (
    <html lang="en-IN" data-scroll-behavior="smooth">
      <body>
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-4"
        >
          Skip to content
        </a>
        <Shell user={c.user} mode={c.mode} allowDemoAdmin={c.mode === 'demo' && demoAdminAllowed()}>
          <div id="content">{children}</div>
          <AdvertisingChoices />
        </Shell>
      </body>
    </html>
  );
}
