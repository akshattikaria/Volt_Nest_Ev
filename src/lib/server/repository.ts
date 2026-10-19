import { demoListings } from '../fixtures';
import { DomainError, Snapshot } from '../domain';
import { context, supabase } from './context';
import { openDemoStore } from './demo-store';
import { assertDemoActionAllowed, demoAdminAllowed } from './demo-security';
export async function getSnapshot(): Promise<Snapshot> {
  const c = await context();
  if (c.mode === 'demo') {
    if (!c.workspace)
      return {
        listings: demoListings.filter((l) => l.status === 'approved'),
        bookings: [],
        payments: [],
        ledger: [],
        history: [],
        waitlist: [],
        user: null,
        mode: 'demo',
        demoAdminEnabled: demoAdminAllowed(),
      };
    const store = openDemoStore(c.workspace);
    try {
      return { ...store.snapshot(c.user), demoAdminEnabled: demoAdminAllowed() };
    } finally {
      store.close();
    }
  }
  const client = await supabase();
  const { data, error } = await client.rpc('marketplace_snapshot');
  if (error) throw new Error(error.message);
  return { ...data, user: c.user, mode: 'supabase' } as Snapshot;
}
export async function mutate(action: string, input: Record<string, unknown>) {
  const c = await context();
  if (c.mode === 'demo') {
    assertDemoActionAllowed(action);
    // Anonymous waitlist uses its own server database; never a shared driver sandbox.
    const workspace = c.workspace ?? '00000000-0000-4000-a000-000000000000';
    if (!c.workspace && action !== 'waitlist')
      throw new DomainError('Choose a demo account to continue', 401);
    const store = openDemoStore(workspace);
    try {
      return store.mutate(c.user, action, input);
    } finally {
      store.close();
    }
  }
  const client = await supabase();
  const { data, error } = await client.rpc('marketplace_action', {
    action_name: action,
    payload: input,
  });
  if (error) throw new DomainError(error.message, error.code === '42501' ? 403 : 400);
  return data;
}
export async function availability(id: string) {
  const c = await context();
  if (c.mode === 'demo') {
    if (!c.workspace) return [];
    const store = openDemoStore(c.workspace);
    try {
      return store.publicAvailability(id);
    } finally {
      store.close();
    }
  }
  const client = await supabase();
  const { data, error } = await client.rpc('listing_availability', { listing_id: id });
  if (error) throw new Error(error.message);
  return data;
}
