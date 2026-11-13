import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { AdministratorSecurity } from '@/components/account';
import { context } from '@/lib/server/context';
export const metadata: Metadata = {
  title: 'Administrator security',
  robots: { index: false, follow: false },
};
export default async function SecurityPage() {
  const c = await context();
  if (c.mode !== 'supabase') notFound();
  if (!c.user) redirect('/login?next=/account/security');
  if (c.user.role !== 'admin') notFound();
  return <AdministratorSecurity />;
}
