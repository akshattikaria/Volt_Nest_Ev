import { afterEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { safeDestination, profileSchema } from '../src/lib/prelaunch';
import {
  authCaptchaToken,
  limitedBody,
  requestOrigin,
  sourceHash,
  verifyCaptcha,
} from '../src/lib/server/request-security';
import { sanitizePhoto } from '../src/lib/server/images';
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
describe('account request boundaries', () => {
  it('rejects external and browser-normalized redirect destinations', () => {
    for (const value of ['//evil.invalid', '/\\evil.invalid', 'https://evil.invalid', '/\nattack'])
      expect(safeDestination(value)).toBe('/dashboard');
    expect(safeDestination('/account?tab=privacy')).toBe('/account?tab=privacy');
  });
  it('validates required driver preferences', () => {
    expect(
      profileSchema.safeParse({
        name: 'Ishaan',
        city: 'Mumbai',
        interest: 'driver',
        vehicle: 'none',
      }).success,
    ).toBe(false);
    expect(
      profileSchema.safeParse({ name: 'Aarav', city: 'Pune', interest: 'host', vehicle: 'none' })
        .success,
    ).toBe(true);
  });
  it('enforces actual streamed body size with no content-length', async () => {
    const request = new Request('https://voltnest.invalid/api/action', {
      method: 'POST',
      body: '123456',
    });
    await expect(limitedBody(request, 5)).rejects.toMatchObject({ status: 413 });
  });
  it('rejects an oversized declared length before reading', async () => {
    const request = new Request('https://voltnest.invalid/api/action', {
      method: 'POST',
      body: '{}',
      headers: { 'content-length': '100' },
    });
    await expect(limitedBody(request, 50)).rejects.toMatchObject({ status: 413 });
  });
  it('requires exact same-origin mutations', () => {
    vi.stubEnv('APP_ORIGIN', 'https://voltnest.invalid');
    expect(() =>
      requestOrigin(
        new Request('https://voltnest.invalid/api/action', {
          headers: { origin: 'https://evil.invalid' },
        }),
      ),
    ).toThrow('not allowed');
    expect(
      requestOrigin(
        new Request('https://internal.invalid/api/action', {
          headers: { origin: 'https://voltnest.invalid' },
        }),
      ),
    ).toBe('https://voltnest.invalid');
  });
  it('matches the local browser host rather than Next internal request hostname', () => {
    vi.stubEnv('APP_ORIGIN', '');
    vi.stubEnv('NODE_ENV', 'development');
    expect(
      requestOrigin(
        new Request('http://localhost:3000/api/demo', {
          headers: { host: '127.0.0.1:3000', origin: 'http://127.0.0.1:3000' },
        }),
      ),
    ).toBe('http://127.0.0.1:3000');
  });
  it('requires explicit APP_ORIGIN for externally hosted production mutations', () => {
    vi.stubEnv('APP_ORIGIN', '');
    vi.stubEnv('NODE_ENV', 'production');
    expect(() =>
      requestOrigin(
        new Request('http://localhost:3000/api/demo', {
          headers: { host: 'voltnest.example', origin: 'https://voltnest.example' },
        }),
      ),
    ).toThrow('configuration');
  });
  it('hashes only the trusted rightmost proxy source without retaining raw addresses', () => {
    vi.stubEnv('RATE_LIMIT_SECRET', 'a'.repeat(32));
    const a = sourceHash(
      new Request('https://voltnest.invalid', {
        headers: { 'x-forwarded-for': 'spoofed, 192.0.2.5' },
      }),
    );
    const b = sourceHash(
      new Request('https://voltnest.invalid', {
        headers: { 'x-forwarded-for': 'other, 192.0.2.5' },
      }),
    );
    expect(a).toBe(b);
    expect(a).toMatch(/^[a-f0-9]{64}$/);
    expect(a).not.toContain('192.0.2.5');
  });
  it('does not allow the development CAPTCHA bypass in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('ALLOW_LOCAL_AUTH_WITHOUT_CAPTCHA', 'true');
    vi.stubEnv('AUTH_CAPTCHA_ENABLED', 'false');
    expect(() => authCaptchaToken('a-valid-looking-token')).toThrow('Accounts are disabled');
  });
  it('lets Supabase redeem auth CAPTCHA exactly once instead of consuming it server-side', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('AUTH_CAPTCHA_ENABLED', 'true');
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    expect(authCaptchaToken('a-valid-looking-token')).toBe('a-valid-looking-token');
    expect(fetchMock).not.toHaveBeenCalled();
  });
  it('rejects CAPTCHA hostname mismatches on public lead submissions', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('TURNSTILE_SECRET_KEY', 'private-placeholder');
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(Response.json({ success: true, hostname: 'different.invalid' })),
    );
    await expect(
      verifyCaptcha('a-valid-looking-token', new Request('https://voltnest.invalid')),
    ).rejects.toMatchObject({ status: 400 });
  });
});
describe('host photo sanitization', () => {
  it('rejects non-raster data even with a claimed image extension', async () => {
    await expect(
      sanitizePhoto(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')),
    ).rejects.toThrow('could not be read');
    await expect(sanitizePhoto(Buffer.from('not an image'))).rejects.toThrow('could not be read');
  });
  it('re-encodes and removes EXIF metadata before a photo becomes readable', async () => {
    const photo = await sharp({
      create: { width: 10, height: 10, channels: 3, background: '#008080' },
    })
      .withExif({ IFD0: { Artist: 'Private host information' } })
      .jpeg()
      .toBuffer();
    expect((await sharp(photo).metadata()).exif).toBeDefined();
    const sanitized = await sanitizePhoto(photo),
      metadata = await sharp(sanitized).metadata();
    expect(metadata.format).toBe('webp');
    expect(metadata.exif).toBeUndefined();
  });
});
