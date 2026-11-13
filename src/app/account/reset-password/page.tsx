import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { AuthForm } from '@/components/auth';
import { context } from '@/lib/server/context';
export const metadata = { title: 'Reset your password', robots: { index: false, follow: false } };
export default async function ResetPassword() {
  const c = await context();
  if (c.mode === 'supabase' && !c.user) redirect('/forgot-password');
  return (
    <Suspense>
      <AuthForm mode={c.mode} intent="reset" />
    </Suspense>
  );
}
