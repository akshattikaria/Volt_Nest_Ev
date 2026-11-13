import { NextRequest, NextResponse } from 'next/server';
import { DomainError } from '@/lib/domain';
import { limitedBody, requestOrigin } from '@/lib/server/request-security';
export async function POST(req: NextRequest) {
  try {
    requestOrigin(req);
    const bytes = await limitedBody(req, 200);
    const { consent } = JSON.parse(new TextDecoder().decode(bytes));
    if (typeof consent !== 'boolean')
      return NextResponse.json({ error: 'Choose an advertising preference' }, { status: 400 });
    const response = NextResponse.json({ ok: true });
    response.cookies.set('vn_ads', consent ? 'v1:granted' : 'v1:denied', {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      path: '/',
      maxAge: 180 * 86400,
    });
    response.headers.set('Cache-Control', 'no-store');
    return response;
  } catch (e) {
    if (e instanceof DomainError)
      return NextResponse.json({ error: e.message }, { status: e.status });
    return NextResponse.json({ error: 'Invalid request' }, { status: 400 });
  }
}
