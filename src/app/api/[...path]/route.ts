import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { ZodError, z } from 'zod';
import { appMode, context, ensureDemoWorkspace, setDemoRole, supabase } from '@/lib/server/context';
import { availability, getSnapshot, mutate } from '@/lib/server/repository';
import { DomainError, listingSchema, waitlistSchema } from '@/lib/domain';
import { createHash, randomUUID } from 'node:crypto';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  try {
    const p = (await params).path.join('/');
    if (p === 'snapshot')
      return NextResponse.json(await getSnapshot(), { headers: { 'Cache-Control': 'no-store' } });
    if (p === 'availability')
      return NextResponse.json(await availability(req.nextUrl.searchParams.get('id') ?? ''), {
        headers: { 'Cache-Control': 'no-store' },
      });
    throw new DomainError('Not found', 404);
  } catch (e) {
    return failure(e);
  }
}
export async function POST(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  try {
    const origin = req.headers.get('origin');
    const expectedOrigin =
      process.env.APP_ORIGIN ?? `${req.nextUrl.protocol}//${req.headers.get('host')}`;
    if (!origin || origin !== expectedOrigin)
      throw new DomainError('Request origin is not allowed', 403);
    if (Number(req.headers.get('content-length')) > 6 * 1024 * 1024)
      throw new DomainError('Request too large', 413);
    const p = (await params).path.join('/');
    if (p === 'upload') {
      const c = await context();
      if (!c.user) throw new DomainError('Sign in to upload a photo', 401);
      if (c.mode === 'demo')
        return NextResponse.json({
          url: '/images/courtyard.svg',
          message: 'Demo uses an illustration; real uploads require Supabase Storage.',
        });
      const data = await req.formData();
      const file = data.get('file');
      if (
        !(file instanceof File) ||
        !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
        file.size > 5 * 1024 * 1024
      )
        throw new DomainError('Use a JPG, PNG or WebP under 5 MB');
      const client = await supabase();
      const key = `${c.user.id}/${randomUUID()}.${file.type.split('/')[1]}`;
      const { error } = await client.storage
        .from('charger-photos')
        .upload(key, file, { contentType: file.type, upsert: false });
      if (error) throw new DomainError(error.message);
      return NextResponse.json({
        url: client.storage.from('charger-photos').getPublicUrl(key).data.publicUrl,
      });
    }
    const body = await req.json();
    if (p === 'demo') {
      if (appMode() !== 'demo') throw new DomainError('Demo accounts are disabled', 403);
      const { role } = z.object({ role: z.enum(['driver', 'host', 'admin']) }).parse(body);
      await setDemoRole(role);
      return NextResponse.json({ ok: true });
    }
    if (p === 'logout') {
      if (appMode() === 'demo') (await cookies()).delete('vn_demo');
      else await (await supabase()).auth.signOut();
      return NextResponse.json({ ok: true });
    }
    if (p === 'auth') {
      if (appMode() !== 'supabase') throw new DomainError('Use a demo account below');
      const v = z
        .object({
          email: z.email(),
          password: z.string().min(10).max(128),
          name: z.string().max(80).optional(),
          register: z.boolean(),
        })
        .parse(body);
      const client = await supabase();
      const result = v.register
        ? await client.auth.signUp({
            email: v.email,
            password: v.password,
            options: {
              data: { display_name: v.name },
              emailRedirectTo: `${expectedOrigin}/auth/callback`,
            },
          })
        : await client.auth.signInWithPassword({ email: v.email, password: v.password });
      if (result.error) throw new DomainError(result.error.message);
      return NextResponse.json({
        message: v.register ? 'Check your email to confirm your account.' : 'Signed in',
      });
    }
    if (p === 'action') {
      const { action, input } = z
        .object({ action: z.string().max(50), input: z.record(z.string(), z.unknown()) })
        .parse(body);
      if (action === 'create_listing' || action === 'edit_listing') listingSchema.parse(input);
      if (action === 'waitlist') waitlistSchema.parse(input);
      if (action === 'waitlist') {
        await ensureDemoWorkspace();
        input.rateKey = createHash('sha256')
          .update(req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local')
          .digest('hex');
      }
      return NextResponse.json({ data: await mutate(action, input) });
    }
    throw new DomainError('Not found', 404);
  } catch (e) {
    return failure(e);
  }
}
function failure(e: unknown) {
  if (e instanceof ZodError)
    return NextResponse.json({ error: e.issues.map((i) => i.message).join('. ') }, { status: 400 });
  if (e instanceof DomainError)
    return NextResponse.json({ error: e.message }, { status: e.status });
  console.error('Request failed', e instanceof Error ? e.message : 'Unknown error');
  return NextResponse.json({ error: 'Something went wrong. Please retry.' }, { status: 500 });
}
