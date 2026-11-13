import type { MetadataRoute } from 'next';
import { publicSiteConfig } from '@/lib/config';
import { canIndexPublicSite } from '@/lib/site-metadata';
export const dynamic = 'force-dynamic';
export default function robots(): MetadataRoute.Robots {
  if (!canIndexPublicSite()) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: {
      userAgent: '*',
      allow: '/',
      disallow: [
        '/api/',
        '/account',
        '/notifications',
        '/admin',
        '/auth/',
        '/login',
        '/register',
        '/dashboard',
        '/host',
        '/bookings',
        '/transactions',
        '/waitlist',
      ],
    },
    sitemap: `${publicSiteConfig.canonicalOrigin}/sitemap.xml`,
  };
}
