import { createServerClient } from '@supabase/ssr';
import { NextRequest, NextResponse } from 'next/server';
import { demoAdminAllowed } from '@/lib/server/demo-security';
/** Refresh credential-backed sessions before RSC reads, persisting refreshed cookies. */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (
    (process.env.APP_MODE ?? 'demo') === 'demo' &&
    !demoAdminAllowed() &&
    (path === '/admin' || path.startsWith('/admin/'))
  ) {
    return NextResponse.json(
      { error: 'Not found' },
      { status: 404, headers: { 'Cache-Control': 'private, no-store' } },
    );
  }
  let response = NextResponse.next({ request });
  if (process.env.APP_MODE !== 'supabase') return response;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return response;
  const client = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(values) {
        for (const { name, value } of values) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of values) response.cookies.set(name, value, options);
      },
    },
  });
  await client.auth.getUser();
  response.headers.set('Cache-Control', 'private, no-store');
  return response;
}
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|images/|api/).*)'] };
