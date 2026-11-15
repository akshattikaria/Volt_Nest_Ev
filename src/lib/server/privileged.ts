import 'server-only';
import { createClient } from '@supabase/supabase-js';
import { DomainError } from '../domain';
/** Limited server-only boundaries: validated lead submissions and sanitized image writes. Normal user operations use RLS. */
export function leadServiceClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new DomainError('Sign-ups open soon. Please check back later.', 503);
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: {
      fetch: (input, init) =>
        fetch(input, {
          ...init,
          signal: init?.signal
            ? AbortSignal.any([init.signal, AbortSignal.timeout(15000)])
            : AbortSignal.timeout(15000),
        }),
    },
  });
}
