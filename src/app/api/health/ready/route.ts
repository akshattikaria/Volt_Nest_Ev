import { NextResponse } from 'next/server';
import { appMode, supabase } from '@/lib/server/context';
export const dynamic = 'force-dynamic';
export async function GET() {
  try {
    const mode = appMode();
    if (mode === 'supabase') {
      const { error } = await (
        await supabase()
      )
        .from('marketplace_settings')
        .select('prelaunch')
        .limit(1)
        .single();
      if (error) throw new Error('Backend unavailable');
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
