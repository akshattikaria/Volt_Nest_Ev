import { redirect } from 'next/navigation';
import { Dashboard } from '@/components/dashboard';
import { getSnapshot } from '@/lib/server/repository';
export default async function DriverDashboard() {
  const s = await getSnapshot();
  if (!s.user) redirect('/login');
  return <Dashboard snapshot={s} />;
}
