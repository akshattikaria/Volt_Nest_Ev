/** Public-safe product configuration. Secrets belong in server-only modules. */
export type RuntimeMode = 'preview' | 'demo' | 'supabase';
export type Environment = Record<string, string | undefined>;
export function resolveRuntime(env: Environment = process.env): RuntimeMode {
  const mode = env.APP_MODE ?? (env.NODE_ENV === 'production' ? '' : 'demo');
  if (!['preview', 'demo', 'supabase'].includes(mode))
    throw new Error('Set APP_MODE explicitly to preview, demo, or supabase');
  return mode as RuntimeMode;
}
export function siteConfiguration(env: Environment = process.env) {
  let canonicalOrigin: string | null = null;
  try {
    const u = new URL(env.APP_ORIGIN ?? '');
    if (
      u.protocol === 'https:' &&
      !u.username &&
      !u.password &&
      u.pathname === '/' &&
      !u.search &&
      !u.hash
    )
      canonicalOrigin = u.origin;
  } catch {
    /* Canonicals stay absent until explicitly configured. */
  }
  const email = env.PUBLIC_CONTACT_EMAIL?.trim();
  return {
    brandName: 'VoltNest',
    canonicalOrigin,
    contactEmail: email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : null,
    reservationsEnabled: false as const,
    chargingPaymentMethod: 'host_direct' as const,
    platformCommissionPercent: 0 as const,
  };
}
export const publicSiteConfig = siteConfiguration();
export function advertisingConfiguration(env: Environment = process.env) {
  const publisher = env.NEXT_PUBLIC_ADSENSE_CLIENT ?? '';
  const home = env.NEXT_PUBLIC_ADSENSE_HOME_SLOT ?? '';
  const guide = env.NEXT_PUBLIC_ADSENSE_GUIDE_SLOT ?? '';
  const enabled =
    env.ADS_ENABLED === 'true' &&
    env.ADS_CMP_ENABLED === 'true' &&
    resolveRuntime(env) === 'supabase' &&
    !!siteConfiguration(env).contactEmail &&
    /^ca-pub-\d{16}$/.test(publisher) &&
    /^\d{6,12}$/.test(home) &&
    /^\d{6,12}$/.test(guide);
  return { enabled, publisher, slots: { home, guide } };
}
