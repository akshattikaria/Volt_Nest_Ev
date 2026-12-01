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
    title: { default: 'VoltNest · EV charging marketplace demo', template: '%s · VoltNest' },
    description: demo
      ? 'Explore an EV charging marketplace portfolio project with fictional chargers, driver and host workflows, and simulated payments.'
      : 'An EV charging marketplace portfolio project with charging guides, account workflows and host application review.',
    ...(publicSiteConfig.canonicalOrigin
      ? { metadataBase: new URL(publicSiteConfig.canonicalOrigin) }
      : {}),
    applicationName: 'VoltNest',
    robots: { index, follow: index },
    openGraph: {
      siteName: 'VoltNest',
      locale: 'en_IN',
      type: 'website',
      title: 'VoltNest · EV charging marketplace demo',
      description: 'Explore a full-stack EV charging marketplace portfolio project.',
    },
  };
}
export const dynamic = 'force-dynamic';
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const c = await context();
  return (
    <html lang="en-IN" data-scroll-behavior="smooth">
      <body>
        <Shell user={c.user} mode={c.mode} allowDemoAdmin={c.mode === 'demo' && demoAdminAllowed()}>
          <div id="content">{children}</div>
          <AdvertisingChoices />
        </Shell>
      </body>
    </html>
  );
}
