import { DomainError } from '../domain';
import { createHmac } from 'node:crypto';
/** Read the actual body size; Content-Length is advisory and may be absent. */
export async function limitedBody(
  request: Request,
  maximum: number,
  timeoutMs?: number,
): Promise<Uint8Array> {
  const length = Number(request.headers.get('content-length'));
  if (Number.isFinite(length) && length > maximum) throw new DomainError('Request too large', 413);
  const reader = request.body?.getReader();
  if (!reader) return new Uint8Array();
  const chunks: Uint8Array[] = [];
  let total = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = timeoutMs
    ? new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new DomainError('Upload timed out. Please retry.', 408));
          void reader.cancel().catch(() => {});
        }, timeoutMs);
      })
    : undefined;
  try {
    for (;;) {
      const part = await (deadline ? Promise.race([reader.read(), deadline]) : reader.read());
      if (part.done) break;
      total += part.value.byteLength;
      if (total > maximum) {
        void reader.cancel().catch(() => {});
        throw new DomainError('Request too large', 413);
      }
      chunks.push(part.value);
    }
  } finally {
    if (timer) clearTimeout(timer);
    reader.releaseLock();
  }
  const result = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    result.set(chunk, offset);
    offset += chunk.length;
  }
  return result;
}
export function requestOrigin(request: Request) {
  let expected = process.env.APP_ORIGIN;
  if (!expected) {
    const internal = new URL(request.url),
      host = request.headers.get('host') || internal.host;
    if (/[\\/@?#\s]/.test(host)) throw new DomainError('Request origin is not allowed', 403);
    let external: URL;
    try {
      external = new URL(`${internal.protocol}//${host}`);
    } catch {
      throw new DomainError('Request origin is not allowed', 403);
    }
    const loopback = ['localhost', '127.0.0.1', '0.0.0.0', '[::1]'].includes(external.hostname);
    if (process.env.NODE_ENV === 'production' && !loopback)
      throw new DomainError('Service configuration is incomplete', 503);
    expected = external.origin;
  }
  let configured: URL;
  try {
    configured = new URL(expected);
  } catch {
    throw new DomainError('Service configuration is incomplete', 503);
  }
  if (
    !['http:', 'https:'].includes(configured.protocol) ||
    configured.origin !== expected ||
    request.headers.get('origin') !== expected
  )
    throw new DomainError('Request origin is not allowed', 403);
  return expected;
}
export function sourceHash(request: Request) {
  const secret = process.env.RATE_LIMIT_SECRET;
  if (!secret || secret.length < 32)
    throw new DomainError('Submissions are disabled in this configuration.', 503);
  // The deployment must provide a trusted, overwritten proxy header. Never retain the raw IP.
  const source = request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown';
  return createHmac('sha256', secret).update(source).digest('hex');
}
export async function verifyCaptcha(token: unknown, request: Request) {
  if (
    process.env.NODE_ENV !== 'production' &&
    process.env.ALLOW_LOCAL_AUTH_WITHOUT_CAPTCHA === 'true'
  )
    return;
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret || typeof token !== 'string' || token.length < 10 || token.length > 2048)
    throw new DomainError('Complete the security check before continuing', 400);
  let response: Response;
  try {
    response = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    throw new DomainError('Security check unavailable. Please retry shortly.', 503);
  }
  const result = await response.json();
  if (
    !response.ok ||
    result.success !== true ||
    (result.hostname && result.hostname !== new URL(process.env.APP_ORIGIN || request.url).hostname)
  )
    throw new DomainError('The security check expired. Please try again.', 400);
}
/** Auth tokens are verified ONCE by Supabase's configured CAPTCHA provider. */
export function authCaptchaToken(token: unknown): string | undefined {
  if (
    process.env.NODE_ENV !== 'production' &&
    process.env.ALLOW_LOCAL_AUTH_WITHOUT_CAPTCHA === 'true'
  )
    return undefined;
  if (process.env.AUTH_CAPTCHA_ENABLED !== 'true')
    throw new DomainError('Accounts are disabled in this configuration.', 503);
  if (typeof token !== 'string' || token.length < 10 || token.length > 2048)
    throw new DomainError('Complete the security check before continuing', 400);
  return token;
}
