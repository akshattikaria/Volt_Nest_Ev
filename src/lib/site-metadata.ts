import type { Metadata } from 'next';
import { publicSiteConfig, resolveRuntime } from './config';
export function canIndexPublicSite() {
  return resolveRuntime() === 'supabase' && Boolean(publicSiteConfig.canonicalOrigin);
}
export function publicMetadata(title: string, description?: string, path?: string): Metadata {
  const index = canIndexPublicSite();
  return {
    title,
    description,
    robots: { index, follow: index },
    ...(index && path && publicSiteConfig.canonicalOrigin
      ? { alternates: { canonical: new URL(path, publicSiteConfig.canonicalOrigin).toString() } }
      : {}),
  };
}
