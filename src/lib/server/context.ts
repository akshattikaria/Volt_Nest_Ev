import { cookies } from 'next/headers';
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { createServerClient } from '@supabase/ssr';
import { DomainError, User } from '../domain';
import { resolveRuntime } from '../config';
import { assertDemoRoleAllowed, demoAdminAllowed } from './demo-security';
import { DemoResources, demoSourceKey } from './demo-resources';
export const appMode = resolveRuntime;
const sessionGlobal = globalThis as typeof globalThis & { voltnestDevSecret?: string };
const devSecret = (sessionGlobal.voltnestDevSecret ??= randomBytes(32).toString('hex'));
function secret() {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === 'production' && appMode() === 'demo')
    throw new Error('Set SESSION_SECRET before running a production demo build');
  return devSecret;
}
export type DemoSession = { workspace: string; role: 'driver' | 'host' | 'admin' | 'visitor' };
export function encodeSession(s: DemoSession) {
  const payload = Buffer.from(JSON.stringify(s)).toString('base64url');
  return `${payload}.${createHmac('sha256', secret()).update(payload).digest('base64url')}`;
}
function decodeSession(value: string): DemoSession | null {
  try {
    const [p, s] = value.split('.');
    const expected = createHmac('sha256', secret()).update(p).digest();
    const actual = Buffer.from(s, 'base64url');
    if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
    const data = JSON.parse(Buffer.from(p, 'base64url').toString());
    if (
      !/^[0-9a-f-]{36}$/.test(data.workspace) ||
      !['driver', 'host', 'admin', 'visitor'].includes(data.role)
    )
      return null;
    return data;
  } catch {
    return null;
  }
}
export async function supabase() {
  const jar = await cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
    key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new Error('Supabase URL and anonymous key are required in supabase mode');
  return createServerClient(url, key, {
    cookies: {
      getAll() {
        return jar.getAll();
      },
      setAll(values) {
        try {
          values.forEach(({ name, value, options }) =>
            jar.set(name, value, {
              ...options,
              httpOnly: true,
              sameSite: 'lax',
              secure: process.env.NODE_ENV === 'production',
            }),
          );
        } catch {
          /* Server component refresh is handled through auth route. */
        }
      },
    },
  });
}
export async function context() {
  if (appMode() === 'preview') return { mode: 'preview' as const, workspace: null, user: null };
  if (appMode() === 'demo') {
    const cookie = (await cookies()).get('vn_demo')?.value;
    const decoded = cookie ? decodeSession(cookie) : null;
    // A signed cookie is not a storage allocation. Retire expired and pre-registry
    // sessions without touching any historical/unmanaged database file.
    const session = decoded && new DemoResources().active(decoded.workspace) ? decoded : null;
    const user: User | null =
      session && session.role !== 'visitor' && (session.role !== 'admin' || demoAdminAllowed())
        ? {
            id: `demo-${session.role}`,
            role: session.role,
            name:
              session.role === 'driver'
                ? 'Ishaan'
                : session.role === 'host'
                  ? 'Aarav'
                  : 'Demo administrator',
            email: `${session.role}@demo.voltnest.invalid`,
          }
        : null;
    return { mode: 'demo' as const, workspace: session?.workspace ?? null, user };
  }
  const client = await supabase();
  const {
    data: { user },
  } = await client.auth.getUser();
  if (!user) return { mode: 'supabase' as const, workspace: null, user: null };
  const { data: p } = await client
    .from('profiles')
    .select('id,display_name,email,is_admin')
    .eq('id', user.id)
    .single();
  return {
    mode: 'supabase' as const,
    workspace: null,
    user: p
      ? ({
          id: p.id,
          name: p.display_name,
          email: p.email,
          role: p.is_admin ? 'admin' : 'driver',
        } as User)
      : null,
  };
}
export async function setDemoRole(role: DemoSession['role'], request?: Request) {
  assertDemoRoleAllowed(role);
  const c = await context();
  if (c.mode !== 'demo') throw new DomainError('Demo accounts are unavailable', 404);
  const allocation = new DemoResources().allocate(demoSourceKey(request, secret()), c.workspace);
  const session: DemoSession = { workspace: allocation.id, role };
  (await cookies()).set('vn_demo', encodeSession(session), {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: Math.max(1, Math.floor((allocation.expires - Date.now()) / 1000)),
  });
  return session;
}

export async function ensureDemoWorkspace(request?: Request) {
  const c = await context();
  if (c.mode === 'demo' && !c.workspace) await setDemoRole('visitor', request);
}
