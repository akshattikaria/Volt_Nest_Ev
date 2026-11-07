import { NextRequest, NextResponse } from 'next/server';
import { appMode, supabase } from '@/lib/server/context';
import { safeDestination } from '@/lib/prelaunch';
export async function GET(req: NextRequest) {
  const origin = process.env.APP_ORIGIN || req.nextUrl.origin;
  if (appMode() !== 'supabase') return NextResponse.redirect(new URL('/login', origin));
  const code = req.nextUrl.searchParams.get('code');
  if (code) {
    const { error } = await (await supabase()).auth.exchangeCodeForSession(code);
    if (!error)
      return NextResponse.redirect(
        new URL(safeDestination(req.nextUrl.searchParams.get('next')), origin),
      );
  }
  return NextResponse.redirect(new URL('/login?error=confirmation', origin));
}
