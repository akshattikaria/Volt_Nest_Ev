import { redirect } from 'next/navigation';
import { Dashboard } from '@/components/dashboard';
import { getSnapshot } from '@/lib/server/repository';
export default async function HostDashboard() {
  const s = await getSnapshot();
  if (!s.user) redirect('/login?next=/host');
  return <Dashboard snapshot={s} kind="host" />;
}
