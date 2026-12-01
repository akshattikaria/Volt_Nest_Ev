import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { proxy } from '../src/proxy';

const sessionCookie = 'sb-auth-auth-token';
const verifierCookie = `${sessionCookie}-code-verifier`;
function request(path: string) {
  const session = {
    access_token: 'revoked-access-token',
    refresh_token: 'revoked-refresh-token',
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    user: { id: '10000000-0000-4000-a000-000000000001' },
  };
  const cookie = (value: unknown) =>
    `base64-${Buffer.from(JSON.stringify(value)).toString('base64url')}`;
  return new NextRequest(`https://voltnest.example${path}`, {
    headers: {
      cookie: `${sessionCookie}=${cookie(session)}; ${verifierCookie}=${cookie('recovery-verifier/PASSWORD_RECOVERY')}`,
    },
  });
}

beforeEach(() => {
  vi.stubEnv('APP_MODE', 'supabase');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://auth.example.invalid');
  vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY', 'local-test-key');
  vi.stubGlobal(
    'fetch',
    vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { code: 'session_not_found', message: 'Session revoked by another browser' },
          { status: 401, headers: { 'x-supabase-api-version': '2024-01-01' } },
        ),
      ),
  );
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('recovery callback session isolation', () => {
  it('preserves the recovery verifier until the callback exchanges its code', async () => {
    const incoming = request('/auth/callback?code=recovery-code&next=/account/reset-password');
    const verifier = incoming.cookies.get(verifierCookie)?.value;
    const response = await proxy(incoming);
    expect(incoming.cookies.get(verifierCookie)?.value).toBe(verifier);
    expect(fetch).not.toHaveBeenCalled();
    expect(response.headers.get('cache-control')).toBe('private, no-store');
    expect(response.headers.get('content-security-policy')).toContain("default-src 'self'");
  });

  it('still verifies and clears revoked sessions on ordinary account requests', async () => {
    const incoming = request('/account');
    await proxy(incoming);
    expect(fetch).toHaveBeenCalledOnce();
    expect(incoming.cookies.get(sessionCookie)?.value).toBe('');
    expect(incoming.cookies.get(verifierCookie)?.value).toBe('');
  });
});
