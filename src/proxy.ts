import { createServerClient } from '@supabase/ssr';
import { NextRequest, NextResponse } from 'next/server';
import { advertisingConfiguration } from '@/lib/config';
import { demoAdminAllowed } from '@/lib/server/demo-security';
/** Refresh verified sessions; scope nonces to each HTML response. */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (
    process.env.APP_MODE === 'demo' &&
    !demoAdminAllowed() &&
    (path === '/admin' || path.startsWith('/admin/'))
  )
    return NextResponse.json(
      { error: 'Not found' },
      { status: 404, headers: { 'Cache-Control': 'private, no-store' } },
    );
  const nonce = Buffer.from(crypto.randomUUID()).toString('base64');
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set('x-nonce', nonce);
  const publicAds =
    (path === '/' || path.startsWith('/guides/')) && advertisingConfiguration().enabled;
  const google = publicAds
    ? ' https://pagead2.googlesyndication.com https://tpc.googlesyndication.com https://www.googletagservices.com https://fundingchoicesmessages.google.com https://googleads.g.doubleclick.net'
    : '';
  let supabaseOrigin = '';
  try {
    if (process.env.NEXT_PUBLIC_SUPABASE_URL)
      supabaseOrigin = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).origin;
  } catch {}
  const policy = [
    "default-src 'self'",
    `script-src 'self' 'nonce-${nonce}' 'strict-dynamic'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''} https://challenges.cloudflare.com${google}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self' ${supabaseOrigin} https://challenges.cloudflare.com${google}${process.env.NODE_ENV === 'development' ? ' ws:' : ''}`,
    `frame-src https://challenges.cloudflare.com${google}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join('; ');
  requestHeaders.set('Content-Security-Policy', policy);
  let response = NextResponse.next({ request: { headers: requestHeaders } });
  // The callback must exchange its PKCE code before validating an old session.
  // Supabase clears pending verifiers when getUser finds a revoked session.
  if (process.env.APP_MODE === 'supabase' && path !== '/auth/callback') {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
      key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (url && key) {
      const client = createServerClient(url, key, {
        cookies: {
          getAll: () => request.cookies.getAll(),
          setAll(values) {
            for (const { name, value } of values) request.cookies.set(name, value);
            requestHeaders.set('cookie', request.cookies.toString());
            response = NextResponse.next({ request: { headers: requestHeaders } });
            for (const { name, value, options } of values)
              response.cookies.set(name, value, {
                ...options,
                httpOnly: true,
                secure: process.env.NODE_ENV === 'production',
                sameSite: 'lax',
              });
          },
        },
      });
      await client.auth.getUser();
    }
  }
  if (
    /^\/(account|admin|auth|login|register|forgot-password|dashboard|host|bookings|transactions|notifications)(\/|$)/.test(
      path,
    )
  )
    response.headers.set('X-Robots-Tag', 'noindex, nofollow');
  response.headers.set('Content-Security-Policy', policy);
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|images/|api/).*)'] };
