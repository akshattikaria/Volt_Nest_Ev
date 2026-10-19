import { Suspense } from 'react';
import { AuthForm } from '@/components/auth';
import { appMode } from '@/lib/server/context';
import { demoAdminAllowed } from '@/lib/server/demo-security';
export default function Login() {
  return (
    <Suspense>
      <AuthForm mode={appMode()} allowDemoAdmin={demoAdminAllowed()} />
    </Suspense>
  );
}
