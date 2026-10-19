import { DomainError } from '../domain';

type DemoEnvironment = { NODE_ENV?: string; PUBLIC_DEMO?: string };

/** Administrative demo personas are for private development/testing only. */
export function demoAdminAllowed(env: DemoEnvironment = process.env): boolean {
  return env.NODE_ENV !== 'production' && env.PUBLIC_DEMO !== 'true';
}

export function assertDemoRoleAllowed(role: string, env: DemoEnvironment = process.env) {
  if (role === 'admin' && !demoAdminAllowed(env)) {
    throw new DomainError('Administrator demo access is disabled on this deployment', 403);
  }
}

export function assertDemoActionAllowed(action: string, env: DemoEnvironment = process.env) {
  if (action === 'moderate' && !demoAdminAllowed(env)) {
    throw new DomainError(
      'Listing moderation is restricted to a private administrator environment',
      403,
    );
  }
}
