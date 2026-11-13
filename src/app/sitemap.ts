import type { MetadataRoute } from 'next';
import { publicSiteConfig } from '@/lib/config';
import { canIndexPublicSite } from '@/lib/site-metadata';
import { guides } from '@/lib/guides';
export const dynamic = 'force-dynamic';
export default function sitemap(): MetadataRoute.Sitemap {
  if (!canIndexPublicSite()) return [];
  return [
    '/',
    '/explore',
    '/map',
    '/how-it-works',
    '/faq',
    '/privacy',
    '/terms',
    '/contact',
    '/guides',
    ...guides.map((g) => `/guides/${g.slug}`),
  ].map((path) => ({
    url: `${publicSiteConfig.canonicalOrigin}${path}`,
    changeFrequency: 'monthly',
    priority: path === '/' ? 1 : 0.6,
  }));
}
