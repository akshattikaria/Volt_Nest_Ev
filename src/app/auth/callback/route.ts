import { NextRequest, NextResponse } from 'next/server';
import { appMode, supabase } from '@/lib/server/context';
import { safeDestination } from '@/lib/prelaunch';
export async function GET(req: NextRequest) {
  const origin = process.env.APP_ORIGIN || req.nextUrl.origin;
  if (appMode() !== 'supabase') return NextResponse.redirect(new URL('/login', origin));
  const code = req.nextUrl.searchParams.get('code');
  let providerCode = req.nextUrl.searchParams.get('error_code');
  let providerStatus: number | undefined;
  if (code) {
    const { error } = await (await supabase()).auth.exchangeCodeForSession(code);
    if (!error)
      return NextResponse.redirect(
        new URL(safeDestination(req.nextUrl.searchParams.get('next')), origin),
      );
    providerCode = error.code ?? null;
    providerStatus = error.status;
  }
  // Only record bounded error identifiers and presence flags. Callback URLs,
  // authorization codes and cookie values contain authentication credentials.
  console.warn('Authentication callback failed', {
    providerCode: providerCode && /^[a-z0-9_]{1,64}$/.test(providerCode) ? providerCode : 'unknown',
    providerStatus,
    codePresent: Boolean(code),
    verifierPresent: req.cookies
      .getAll()
      .some(({ name, value }) => name.endsWith('-code-verifier') && Boolean(value)),
  });
  return NextResponse.redirect(new URL('/login?error=confirmation', origin));
}
