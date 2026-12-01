import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NextRequest } from 'next/server';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GET } from '../src/app/auth/callback/route';
import { AuthForm } from '../src/components/auth';

const backend = vi.hoisted(() => ({ mode: 'supabase', exchange: vi.fn(), query: '' }));
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  useSearchParams: () => new URLSearchParams(backend.query),
}));
vi.mock('@/lib/server/context', () => ({
  appMode: () => backend.mode,
  supabase: async () => ({ auth: { exchangeCodeForSession: backend.exchange } }),
}));

beforeEach(() => {
  backend.mode = 'supabase';
  backend.query = '';
  backend.exchange.mockReset().mockResolvedValue({ error: null });
  vi.stubEnv('APP_ORIGIN', 'https://voltnest.example');
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe('authentication callback', () => {
  it('exchanges the code and returns to password recovery', async () => {
    const response = await GET(
      new NextRequest(
        'https://internal.invalid/auth/callback?code=auth-code&next=/account/reset-password',
      ),
    );
    expect(backend.exchange).toHaveBeenCalledWith('auth-code');
    expect(response.headers.get('location')).toBe(
      'https://voltnest.example/account/reset-password',
    );
  });

  it('rejects external destinations after a successful exchange', async () => {
    const response = await GET(
      new NextRequest('https://voltnest.example/auth/callback?code=auth-code&next=//evil.invalid'),
    );
    expect(response.headers.get('location')).toBe('https://voltnest.example/dashboard');
  });

  it('records safe diagnostics for failed exchanges without authentication credentials', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    backend.exchange.mockResolvedValue({
      error: { code: 'bad_code_verifier', status: 400, message: 'private-provider-details' },
    });
    const response = await GET(
      new NextRequest('https://voltnest.example/auth/callback?code=private-auth-code', {
        headers: { cookie: 'sb-test-auth-token-code-verifier=private-verifier' },
      }),
    );
    expect(response.headers.get('location')).toBe(
      'https://voltnest.example/login?error=confirmation',
    );
    expect(warning).toHaveBeenCalledWith('Authentication callback failed', {
      providerCode: 'bad_code_verifier',
      providerStatus: 400,
      codePresent: true,
      verifierPresent: true,
    });
    const logged = JSON.stringify(warning.mock.calls);
    for (const credential of ['private-auth-code', 'private-verifier', 'private-provider-details'])
      expect(logged).not.toContain(credential);
  });

  it('handles a missing code and redacts unrecognized provider identifiers', async () => {
    const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
    await GET(
      new NextRequest('https://voltnest.example/auth/callback?error_code=private%20details'),
    );
    expect(backend.exchange).not.toHaveBeenCalled();
    expect(warning).toHaveBeenCalledWith('Authentication callback failed', {
      providerCode: 'unknown',
      providerStatus: undefined,
      codePresent: false,
      verifierPresent: false,
    });
  });

  it('keeps callbacks closed outside the Supabase runtime', async () => {
    backend.mode = 'preview';
    const response = await GET(
      new NextRequest('https://voltnest.example/auth/callback?code=auth-code'),
    );
    expect(backend.exchange).not.toHaveBeenCalled();
    expect(response.headers.get('location')).toBe('https://voltnest.example/login');
  });

  it('explains a failed callback and provides a password recovery link', () => {
    backend.query = 'error=confirmation';
    const html = renderToStaticMarkup(createElement(AuthForm, { mode: 'supabase' }));
    expect(html).toContain('This account link could not be verified.');
    expect(html).toContain('role="alert"');
    expect(html).toContain('href="/forgot-password"');
  });

  it('does not display arbitrary provider error text', () => {
    backend.query = 'error=private-provider-details';
    const html = renderToStaticMarkup(createElement(AuthForm, { mode: 'supabase' }));
    expect(html).not.toContain('private-provider-details');
    expect(html).not.toContain('role="alert"');
  });
});
