import { SiteLink as Link } from '@/components/site-link';
import { notFound, redirect } from 'next/navigation';
import { Admin } from '@/components/dashboard';
import { getSnapshot } from '@/lib/server/repository';
import { appMode } from '@/lib/server/context';
import { demoAdminAllowed } from '@/lib/server/demo-security';
export default async function AdminPage() {
  if (appMode() === 'demo' && !demoAdminAllowed()) notFound();
  const s = await getSnapshot();
  if (!s.user) redirect('/login?next=/admin');
  if (s.user.role !== 'admin')
    return (
      <div className="page py-20 text-center">
        <h1 className="section-title">Administrator access required.</h1>
        <p className="my-4 muted">Your current account does not have administrator permissions.</p>
        {s.mode === 'demo' && (
          <Link className="text-teal-700 underline" href="/login?next=/admin">
            Switch to the administrator demo
          </Link>
        )}
      </div>
    );
  return <Admin snapshot={s} />;
}
