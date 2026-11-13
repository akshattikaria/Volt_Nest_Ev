import { WaitlistForm } from '@/components/waitlist';
import { appMode } from '@/lib/server/context';
import { siteConfiguration } from '@/lib/config';
export default function Waitlist() {
  const mode = appMode();
  const canSubmit =
    mode === 'demo' ||
    (mode === 'supabase' &&
      !!siteConfiguration().contactEmail &&
      !!process.env.SUPABASE_SERVICE_ROLE_KEY &&
      !!process.env.TURNSTILE_SECRET_KEY &&
      !!process.env.RATE_LIMIT_SECRET);
  return <WaitlistForm mode={mode} canSubmit={canSubmit} />;
}
