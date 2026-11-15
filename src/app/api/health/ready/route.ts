import { NextResponse } from 'next/server';
import { appMode, supabase } from '@/lib/server/context';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const mode = appMode();
    if (mode === 'supabase') {
      // The settings table also exists in the original simulator schema. Require
      // the current additive migrations before routing product traffic here.
      const { data, error } = await (
        await supabase()
      )
        .rpc('prelaunch_readiness')
        .abortSignal(AbortSignal.timeout(3000));
      if (error || data?.schemaVersion !== '202611140003' || data?.ready !== true)
        throw new Error('Backend unavailable or migrations incomplete');
    }
    return NextResponse.json(
      { status: 'ready', mode, reservationsEnabled: false },
      { headers: { 'Cache-Control': 'no-store' } },
    );
  } catch {
    return NextResponse.json(
      { status: 'unavailable' },
      { status: 503, headers: { 'Cache-Control': 'no-store' } },
    );
  }
}
