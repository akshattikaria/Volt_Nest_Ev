import { Suspense } from 'react';
import { AuthForm } from '@/components/auth';
import { appMode } from '@/lib/server/context';
export const metadata = { title: 'Recover your account', robots: { index: false, follow: false } };
export default function ForgotPassword() {
  return (
    <Suspense>
      <AuthForm mode={appMode()} intent="recover" />
    </Suspense>
  );
}
