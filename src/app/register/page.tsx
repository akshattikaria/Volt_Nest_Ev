import { Suspense } from 'react';
import { AuthForm } from '@/components/auth';
import { appMode } from '@/lib/server/context';
import { demoAdminAllowed } from '@/lib/server/demo-security';
export default function Register() {
  return (
    <Suspense>
      <AuthForm mode={appMode()} register allowDemoAdmin={demoAdminAllowed()} />
    </Suspense>
  );
}
