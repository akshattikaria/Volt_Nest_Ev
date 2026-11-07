import { describe, it, expect } from 'vitest';
import { advertisingConfiguration, resolveRuntime, siteConfiguration } from '../src/lib/config';
import { pricing } from '../src/lib/domain';
const ads = {
  APP_MODE: 'supabase',
  ADS_ENABLED: 'true',
  ADS_CMP_ENABLED: 'true',
  PUBLIC_CONTACT_EMAIL: 'privacy@example.com',
  NEXT_PUBLIC_ADSENSE_CLIENT: 'ca-pub-1234567890123456',
  NEXT_PUBLIC_ADSENSE_HOME_SLOT: '1234567890',
  NEXT_PUBLIC_ADSENSE_GUIDE_SLOT: '9876543210',
};
describe('Explicit runtime and prelaunch capabilities', () => {
  it('allows development demo but never silently enables a production demo', () => {
    expect(resolveRuntime({ NODE_ENV: 'development' })).toBe('demo');
    expect(() => resolveRuntime({ NODE_ENV: 'production' })).toThrow('APP_MODE');
    expect(resolveRuntime({ NODE_ENV: 'production', APP_MODE: 'preview' })).toBe('preview');
    expect(() => resolveRuntime({ APP_MODE: 'live' })).toThrow();
  });
  it('advertises direct host payments and keeps real reservations off', () => {
    expect(siteConfiguration({})).toMatchObject({
      platformCommissionPercent: 0,
      chargingPaymentMethod: 'host_direct',
      reservationsEnabled: false,
    });
    expect(pricing(20000)).toMatchObject({ host: 20000, commission: 0 });
    // Legacy snapshots remain computable rather than rewriting earlier agreements.
    expect(pricing(20000, 30, 12)).toMatchObject({ host: 17600, commission: 2400 });
  });
  it('rejects unsafe canonical and contact configuration', () => {
    for (const url of [
      'http://example.com',
      'https://user:secret@example.com',
      'https://example.com/path',
      'https://example.com/?x=1',
    ])
      expect(siteConfiguration({ APP_ORIGIN: url }).canonicalOrigin).toBeNull();
    expect(siteConfiguration({ APP_ORIGIN: 'https://example.com' }).canonicalOrigin).toBe(
      'https://example.com',
    );
    expect(siteConfiguration({ PUBLIC_CONTACT_EMAIL: 'invalid' }).contactEmail).toBeNull();
  });
});
describe('Advertising activation boundaries', () => {
  it('is off without every explicit provider and privacy prerequisite', () => {
    expect(advertisingConfiguration({ APP_MODE: 'preview' }).enabled).toBe(false);
    expect(advertisingConfiguration(ads).enabled).toBe(true);
    for (const key of [
      'ADS_ENABLED',
      'ADS_CMP_ENABLED',
      'PUBLIC_CONTACT_EMAIL',
      'NEXT_PUBLIC_ADSENSE_CLIENT',
      'NEXT_PUBLIC_ADSENSE_HOME_SLOT',
      'NEXT_PUBLIC_ADSENSE_GUIDE_SLOT',
    ])
      expect(advertisingConfiguration({ ...ads, [key]: '' }).enabled).toBe(false);
    for (const mode of ['demo', 'preview'])
      expect(advertisingConfiguration({ ...ads, APP_MODE: mode }).enabled).toBe(false);
  });
  it('rejects injected publisher configuration', () => {
    expect(
      advertisingConfiguration({
        ...ads,
        NEXT_PUBLIC_ADSENSE_CLIENT: 'ca-pub-123" onload="alert(1)',
      }).enabled,
    ).toBe(false);
  });
});
