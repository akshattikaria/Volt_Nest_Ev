import { NextRequest, NextResponse } from 'next/server';
import { cookies } from 'next/headers';
import { ZodError, z } from 'zod';
import { appMode, context, ensureDemoWorkspace, setDemoRole, supabase } from '@/lib/server/context';
import {
  availability,
  getAdminQueue,
  getSnapshot,
  getPrelaunchDashboard,
  getPublicListings,
  mutate,
} from '@/lib/server/repository';
import { DomainError, listingSchema, waitlistSchema } from '@/lib/domain';
import {
  adminQueueQuerySchema,
  moderatePublicationSchema,
  profileSchema,
  setPublicationSchema,
} from '@/lib/prelaunch';
import { siteConfiguration } from '@/lib/config';
import {
  limitedBody,
  requestOrigin,
  sourceHash,
  verifyCaptcha,
  authCaptchaToken,
} from '@/lib/server/request-security';
import { leadServiceClient } from '@/lib/server/privileged';
import { createHash, randomUUID } from 'node:crypto';
import { sanitizePhoto } from '@/lib/server/images';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
const noStore = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex, nofollow' };
const json = (value: unknown, status = 200) =>
  NextResponse.json(value, { status, headers: noStore });
export async function GET(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  try {
    const p = (await params).path.join('/');
    if (p === 'snapshot') return json(await getSnapshot());
    if (p === 'listings') {
      const raw = Object.fromEntries(req.nextUrl.searchParams.entries());
      const query = z
        .object({
          page: z.coerce.number().int().min(1).max(10000).default(1),
          pageSize: z.coerce.number().int().min(1).max(100).default(12),
          q: z.string().max(100).optional(),
          city: z.string().max(80).optional(),
          connector: z.enum(['', 'Type 2', 'CCS2', 'LECCS']).optional(),
          vehicle: z.enum(['', 'car', 'two-wheeler']).optional(),
          speed: z.enum(['', 'ac', 'fast']).optional(),
          maxPrice: z.coerce.number().int().min(0).max(1000000).optional(),
          available: z.enum(['true', 'false']).optional(),
        })
        .parse(raw);
      return json(await getPublicListings({ ...query, available: query.available === 'true' }));
    }
    if (p === 'prelaunch') {
      const c = await context();
      if (c.mode !== 'supabase' || !c.user) throw new DomainError('Sign in to continue', 401);
      const page = z.coerce
        .number()
        .int()
        .min(1)
        .max(10000)
        .parse(req.nextUrl.searchParams.get('page') || 1);
      return json(
        await getPrelaunchDashboard({
          page,
          search: (req.nextUrl.searchParams.get('q') || '').slice(0, 100),
          status: (req.nextUrl.searchParams.get('status') || '').slice(0, 40),
        }),
      );
    }
    if (p === 'prelaunch/queue')
      return json(
        await getAdminQueue(
          adminQueueQuerySchema.parse(Object.fromEntries(req.nextUrl.searchParams.entries())),
        ),
      );
    if (p === 'availability')
      return json(await availability(req.nextUrl.searchParams.get('id') ?? ''));
    if (p === 'account/export') {
      const c = await context();
      if (c.mode !== 'supabase' || !c.user)
        throw new DomainError('Sign in to export your information', 401);
      const { data, error } = await (await supabase()).rpc('export_account');
      if (error) throw new DomainError('Unable to prepare your export. Please retry.');
      return NextResponse.json(data, {
        headers: {
          ...noStore,
          'Content-Disposition': 'attachment; filename="voltnest-account.json"',
        },
      });
    }
    if (p === 'account/mfa') {
      await administrator();
      const client = await supabase();
      const [{ data: factors, error }, { data: assurance }] = await Promise.all([
        client.auth.mfa.listFactors(),
        client.auth.mfa.getAuthenticatorAssuranceLevel(),
      ]);
      if (error) throw new DomainError('Unable to load security settings');
      return json({
        factors: factors.totp.map((f) => ({
          id: f.id,
          status: f.status,
          friendlyName: f.friendly_name,
        })),
        level: assurance?.currentLevel,
      });
    }
    throw new DomainError('Not found', 404);
  } catch (e) {
    return failure(e);
  }
}
async function administrator() {
  const c = await context();
  if (c.mode !== 'supabase' || c.user?.role !== 'admin')
    throw new DomainError('Administrator access required', 403);
  return c;
}
export async function POST(req: NextRequest, { params }: { params: Promise<{ path: string[] }> }) {
  try {
    const origin = requestOrigin(req),
      p = (await params).path.join('/');
    const mode = appMode();
    if (mode === 'preview')
      throw new DomainError('Sign-ups open soon. Please check back later.', 503);
    if (p === 'upload') return await upload(req);
    const bytes = await limitedBody(req, 48 * 1024);
    let body: unknown;
    try {
      body = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      throw new DomainError('Send a valid JSON request');
    }
    if (p === 'demo') {
      if (mode !== 'demo') throw new DomainError('Demo accounts are disabled', 403);
      const { role } = z.object({ role: z.enum(['driver', 'host', 'admin']) }).parse(body);
      await setDemoRole(role);
      return json({ ok: true });
    }
    if (p === 'logout') {
      if (mode === 'demo') (await cookies()).delete('vn_demo');
      else await (await supabase()).auth.signOut();
      return json({ ok: true });
    }
    if (p === 'auth' || p.startsWith('auth/')) return await authentication(p, body, origin);
    if (p === 'account/mfa/enroll') {
      await administrator();
      const client = await supabase();
      const { data: existing } = await client.auth.mfa.listFactors();
      // Remove abandoned enrollment factors so retries do not exhaust the account limit.
      for (const factor of existing?.all || [])
        if (factor.status === 'unverified') await client.auth.mfa.unenroll({ factorId: factor.id });
      const { data, error } = await client.auth.mfa.enroll({
        factorType: 'totp',
        friendlyName: 'VoltNest administrator',
      });
      if (error) throw new DomainError('Unable to begin two-factor setup. Please retry.');
      return json({ factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
    }
    if (p === 'account/mfa/verify') {
      await administrator();
      const input = z.object({ factorId: z.uuid(), code: z.string().regex(/^\d{6}$/) }).parse(body);
      const { error } = await (await supabase()).auth.mfa.challengeAndVerify(input);
      if (error) throw new DomainError('That code could not be verified. Try the current code.');
      return json({ message: 'Two-factor authentication verified.' });
    }
    if (p === 'action') {
      const { action, input } = z
        .object({ action: z.string().min(1).max(50), input: z.record(z.string(), z.unknown()) })
        .parse(body);
      if (mode === 'demo' && (action === 'create_listing' || action === 'edit_listing'))
        listingSchema.parse(input);
      if (action === 'update_profile') profileSchema.parse(input);
      if (action === 'toggle_saved') z.object({ listingId: z.uuid() }).parse(input);
      if (action === 'clear_unavailable_saved') z.strictObject({}).parse(input);
      if (action === 'set_publication') setPublicationSchema.parse(input);
      if (action === 'moderate_publication') moderatePublicationSchema.parse(input);
      if (action === 'save_application')
        z.object({
          id: z.uuid().optional(),
          details: z.record(z.string(), z.unknown()),
          replaceDetails: z.boolean().optional(),
        }).parse(input);
      if (action === 'submit_application') z.object({ id: z.uuid() }).parse(input);
      if (action === 'review_application')
        z.object({
          id: z.uuid(),
          status: z.enum(['approved', 'rejected', 'changes_requested']),
          reason: z.string().trim().min(5).max(1500),
        }).parse(input);
      if (action === 'privacy_request')
        z.object({
          kind: z.enum(['deletion', 'export']),
          reason: z.string().max(1000).optional(),
        }).parse(input);
      if (action === 'waitlist') {
        const validated = waitlistSchema.parse(input);
        if (mode === 'supabase') {
          if (!siteConfiguration().contactEmail)
            throw new DomainError('Sign-ups open soon. Please check back later.', 503);
          await verifyCaptcha(input.captchaToken, req);
          const { data: submission, error } = await leadServiceClient().rpc(
            'server_submit_waitlist',
            { payload: validated, source_key: sourceHash(req) },
          );
          if (error) {
            if (/rate|limit|busy|later/i.test(error.message))
              throw new DomainError('Too many requests. Please try again later.', 429);
            throw new DomainError('Unable to save your interest. Please try again.');
          }
          if (submission?.limited)
            throw new DomainError('Too many requests. Please try again later.', 429);
          // Same response for new/existing email addresses avoids publishing subscriber information.
          return json({ data: { message: 'Your interest has been recorded. Thank you.' } });
        }
        await ensureDemoWorkspace();
        input.rateKey = createHash('sha256')
          .update(req.headers.get('x-forwarded-for')?.split(',')[0] ?? 'local')
          .digest('hex');
      }
      return json({ data: await mutate(action, input) });
    }
    throw new DomainError('Not found', 404);
  } catch (e) {
    return failure(e);
  }
}
async function authentication(path: string, body: unknown, origin: string) {
  if (appMode() !== 'supabase') throw new DomainError('Use a demonstration account below');
  const client = await supabase();
  if (path === 'auth/reset') {
    const { password } = z.object({ password: z.string().min(10).max(128) }).parse(body);
    const {
      data: { user },
    } = await client.auth.getUser();
    if (!user) throw new DomainError('Open a valid password recovery link first', 401);
    const { error } = await client.auth.updateUser({ password });
    if (error)
      throw new DomainError('Unable to update your password. Request a new recovery link.');
    const { error: revokeError } = await client.auth.signOut({ scope: 'others' });
    return json({
      message: revokeError
        ? 'Password updated. Other sessions could not be signed out; please retry from account settings.'
        : 'Password updated. Other sessions have been signed out.',
    });
  }
  if (path === 'auth/resend' || path === 'auth/recover') {
    const v = z
      .object({ email: z.email().max(254), captchaToken: z.string().max(2048).optional() })
      .parse(body);
    const captchaToken = authCaptchaToken(v.captchaToken);
    if (path === 'auth/resend')
      await client.auth.resend({
        type: 'signup',
        email: v.email,
        options: { emailRedirectTo: `${origin}/auth/callback`, captchaToken },
      });
    else
      await client.auth.resetPasswordForEmail(v.email, {
        redirectTo: `${origin}/auth/callback?next=/account/reset-password`,
        captchaToken,
      });
    return json({
      message:
        'If that address is eligible, an email will arrive shortly. Check your spam folder too.',
    });
  }
  if (path !== 'auth') throw new DomainError('Not found', 404);
  const v = z
    .object({
      email: z.email().max(254),
      password: z.string().min(10).max(128),
      name: z.string().trim().min(2).max(80).optional(),
      register: z.boolean(),
      captchaToken: z.string().max(2048).optional(),
    })
    .parse(body);
  const captchaToken = authCaptchaToken(v.captchaToken);
  if (v.register && process.env.NODE_ENV === 'production' && !siteConfiguration().contactEmail)
    throw new DomainError('Accounts open soon. Please check back later.', 503);
  const result = v.register
    ? await client.auth.signUp({
        email: v.email,
        password: v.password,
        options: {
          data: { display_name: v.name },
          emailRedirectTo: `${origin}/auth/callback`,
          captchaToken,
        },
      })
    : await client.auth.signInWithPassword({
        email: v.email,
        password: v.password,
        options: { captchaToken },
      });
  if (result.error)
    throw new DomainError(
      v.register
        ? 'Unable to register. Please retry or sign in to an existing account.'
        : 'Unable to sign in. Check your credentials and confirm your email.',
    );
  return json({ message: v.register ? 'Check your email to confirm your account.' : 'Signed in' });
}
async function upload(req: NextRequest) {
  const c = await context();
  if (!c.user) throw new DomainError('Sign in to upload a photo', 401);
  if (c.mode === 'demo')
    return json({
      url: '/images/courtyard.svg',
      message: 'Demo uses an illustration; real uploads require Supabase Storage.',
    });
  const bytes = await limitedBody(req, 6 * 1024 * 1024);
  const form = await new Response(bytes as unknown as BodyInit, {
    headers: { 'Content-Type': req.headers.get('content-type') || '' },
  }).formData();
  const file = form.get('file');
  if (
    !(file instanceof File) ||
    !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  )
    throw new DomainError('Use a JPG, PNG or WebP under 5 MB');
  const image = await sanitizePhoto(Buffer.from(await file.arrayBuffer()));
  const key = `${c.user.id}/${randomUUID()}.webp`;
  const { error } = await leadServiceClient()
    .storage.from('charger-drafts')
    .upload(key, image, { contentType: 'image/webp', upsert: false });
  if (error) throw new DomainError('Unable to upload your photo. Please retry.');
  const { data, error: signError } = await (
    await supabase()
  ).storage
    .from('charger-drafts')
    .createSignedUrl(key, 600);
  if (signError || !data)
    throw new DomainError('Photo saved, but preview is unavailable. Please refresh.');
  return json({ key, path: key, url: data.signedUrl });
}
function failure(e: unknown) {
  if (e instanceof ZodError) return json({ error: e.issues.map((i) => i.message).join('. ') }, 400);
  if (e instanceof DomainError) return json({ error: e.message }, e.status);
  console.error('Request failed:', e instanceof Error ? e.name : 'UnknownError');
  return json({ error: 'Something went wrong. Please retry.' }, 500);
}
