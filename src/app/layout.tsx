import type { Metadata } from 'next';
import './globals.css';
import 'leaflet/dist/leaflet.css';
import { Shell } from '@/components/shell';
import { context } from '@/lib/server/context';
import { demoAdminAllowed } from '@/lib/server/demo-security';
export const metadata: Metadata = {
  title: { default: 'VoltNest · A little space. A lot of charge.', template: '%s · VoltNest' },
  description:
    'Explore a peer-to-peer EV charging marketplace for India. Fictional demo chargers, transparent slot pricing, and simulated payments.',
  robots: { index: false, follow: false },
};
export const dynamic = 'force-dynamic';
export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const c = await context();
  return (
    <html lang="en-IN">
      <body>
        <a
          href="#content"
          className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:bg-white focus:p-4"
        >
          Skip to content
        </a>
        <Shell user={c.user} mode={c.mode} allowDemoAdmin={c.mode === 'demo' && demoAdminAllowed()}>
          <div id="content">{children}</div>
        </Shell>
      </body>
    </html>
  );
}
