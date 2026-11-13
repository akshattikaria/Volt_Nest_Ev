import { demoListings } from '../fixtures';
import { DomainError, Snapshot, Listing, filterListings } from '../domain';
import type {
  AdminQueuePage,
  AdminQueueQuery,
  HostApplication,
  PrelaunchDashboard,
} from '../prelaunch';
import { prelaunchActions } from '../prelaunch';
import { context, supabase } from './context';
import { openDemoStore } from './demo-store';
import { assertDemoActionAllowed, demoAdminAllowed } from './demo-security';
const empty = { listings: [], bookings: [], payments: [], ledger: [], history: [], waitlist: [] };
function databaseFailure(error: { message: string; code?: string }) {
  if (error.code === '40001')
    return new DomainError('Listing publication changed. Refresh its status and try again.', 409);
  if (error.code === '42501')
    return new DomainError(
      'You do not have permission for this action. Administrators must verify two-factor authentication.',
      403,
    );
  return new DomainError(error.message, error.code === 'P0002' ? 404 : 400);
}
export type DashboardQuery = { page?: number; pageSize?: number; search?: string; status?: string };
async function signApplicationPhotos(application: HostApplication) {
  if (!application.details.photos?.length) return;
  const client = await supabase();
  application.details.photos = await Promise.all(
    application.details.photos.map(async (photo) => {
      const { data } = await client.storage.from('charger-drafts').createSignedUrl(photo.key, 600);
      return { key: photo.key, ...(data?.signedUrl ? { url: data.signedUrl } : {}) };
    }),
  );
}

export async function getAdminQueue(query: AdminQueueQuery): Promise<AdminQueuePage> {
  const c = await context();
  if (c.mode !== 'supabase' || !c.user) throw new DomainError('Sign in to continue', 401);
  if (c.user.role !== 'admin') throw new DomainError('Administrator access required', 403);
  const { data, error } = await (
    await supabase()
  ).rpc('prelaunch_admin_queue', {
    queue_name: query.queue,
    page_number: query.page,
    page_size: query.pageSize,
    search_text: query.q,
    status_filter: query.status,
  });
  if (error) throw databaseFailure(error);
  const result = data as AdminQueuePage;
  if (result.queue === 'applications') await Promise.all(result.items.map(signApplicationPhotos));
  return result;
}

export async function getPrelaunchDashboard(
  query: DashboardQuery = {},
): Promise<PrelaunchDashboard> {
  const client = await supabase();
  const { data, error } = await client.rpc('prelaunch_dashboard', {
    page_number: query.page || 1,
    page_size: Math.min(query.pageSize || 20, 100),
    search_text: query.search || '',
    status_filter: query.status || '',
  });
  if (error) throw databaseFailure(error);
  const dashboard = data as PrelaunchDashboard;
  await Promise.all((dashboard.applications || []).map(signApplicationPhotos));
  return dashboard;
}
export async function getSnapshot(query: DashboardQuery = {}): Promise<Snapshot> {
  const c = await context();
  if (c.mode === 'preview')
    return { ...empty, user: null, mode: 'preview', demoAdminEnabled: false };
  if (c.mode === 'demo') {
    if (!c.workspace)
      return {
        ...empty,
        listings: demoListings.filter((l) => l.status === 'approved'),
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
  const { data, error } = await client.rpc('prelaunch_listings', {
    page_number: 1,
    page_size: 100,
    search_text: '',
    city_filter: '',
    connector_filter: '',
    vehicle_filter: '',
    speed_filter: '',
    max_price_paise: 1000000,
    available_only: false,
  });
  if (error) throw databaseFailure(error);
  const listings = (data.listings || []) as (Listing & { photoKeys?: string[] })[];
  await Promise.all(
    listings.map(async (listing) => {
      if (!listing.photoKeys?.length) return;
      const { data: photo } = await client.storage
        .from('charger-drafts')
        .createSignedUrl(listing.photoKeys[0], 600);
      if (photo?.signedUrl) listing.image = photo.signedUrl;
    }),
  );
  const prelaunch = c.user ? await getPrelaunchDashboard(query) : undefined;
  if (prelaunch?.savedListings?.length) {
    const saved = await signListingPhotos(prelaunch.savedListings);
    for (const listing of saved)
      if (!listings.some((existing) => existing.id === listing.id)) listings.push(listing);
  }
  return {
    ...empty,
    listings,
    user: c.user,
    mode: 'supabase',
    prelaunch,
    stats: prelaunch?.stats,
    waitlist: prelaunch?.waitlist || [],
  } as Snapshot;
}
export async function mutate(action: string, input: Record<string, unknown>) {
  const c = await context();
  if (c.mode === 'preview')
    throw new DomainError('Sign-ups open soon. Please check back later.', 503);
  if (c.mode === 'demo') {
    assertDemoActionAllowed(action);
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
  if (!prelaunchActions.has(action))
    throw new DomainError('Reservations and charging payments are not open during prelaunch.', 409);
  if (!c.user) throw new DomainError('Sign in to continue', 401);
  const client = await supabase();
  const rpc =
    action === 'set_publication' || action === 'moderate_publication'
      ? 'prelaunch_publication_action'
      : 'prelaunch_action';
  const { data, error } = await client.rpc(rpc, {
    action_name: action,
    payload: input,
  });
  if (error) throw databaseFailure(error);
  return data;
}
export async function availability(id: string) {
  const c = await context();
  if (c.mode !== 'demo') return [];
  if (!c.workspace) return [];
  const store = openDemoStore(c.workspace);
  try {
    return store.publicAvailability(id);
  } finally {
    store.close();
  }
}
export type DiscoveryQuery = {
  page?: number;
  pageSize?: number;
  q?: string;
  city?: string;
  connector?: string;
  vehicle?: string;
  speed?: string;
  maxPrice?: number;
  available?: boolean;
};
async function signListingPhotos(listings: Listing[]) {
  const client = await supabase();
  await Promise.all(
    listings.map(async (listing) => {
      const keys = (listing as Listing & { photoKeys?: string[] }).photoKeys || [];
      const photos = await Promise.all(
        keys.map(async (key) => {
          const { data } = await client.storage.from('charger-drafts').createSignedUrl(key, 600);
          return data?.signedUrl;
        }),
      );
      const urls = photos.filter((url): url is string => !!url);
      if (urls.length) {
        listing.image = urls[0];
        (listing as Listing & { photos?: string[] }).photos = urls;
      }
    }),
  );
  return listings;
}
export async function getPublicListings(query: DiscoveryQuery = {}) {
  const c = await context(),
    page = query.page || 1,
    pageSize = Math.min(query.pageSize || 12, 100);
  if (c.mode === 'preview') return { listings: [], pagination: { page, pageSize, total: 0 } };
  if (c.mode === 'demo') {
    const snapshot = await getSnapshot();
    const listings = filterListings(snapshot.listings, {
      city: query.city,
      q: query.q,
      connector: query.connector,
      vehicle: query.vehicle,
      speed: query.speed,
      maxPrice: query.maxPrice,
      available: query.available,
    });
    return {
      listings: listings.slice((page - 1) * pageSize, page * pageSize),
      pagination: { page, pageSize, total: listings.length },
    };
  }
  const client = await supabase();
  const { data, error } = await client.rpc('prelaunch_listings', {
    page_number: page,
    page_size: pageSize,
    search_text: query.q || '',
    city_filter: query.city === 'All cities' ? '' : query.city || '',
    connector_filter: query.connector || '',
    vehicle_filter: query.vehicle || '',
    speed_filter: query.speed || '',
    max_price_paise: query.maxPrice ?? 1000000,
    available_only: query.available || false,
  });
  if (error) throw databaseFailure(error);
  return { ...data, listings: await signListingPhotos(data.listings || []) };
}
export async function getListing(id: string): Promise<Listing | null> {
  const c = await context();
  if (c.mode === 'preview') return null;
  if (c.mode === 'demo') return (await getSnapshot()).listings.find((l) => l.id === id) || null;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data, error } = await (await supabase()).rpc('prelaunch_listing', { listing_id: id });
  if (error) throw databaseFailure(error);
  if (!data) return null;
  return (await signListingPhotos([data]))[0];
}
export async function getHostApplication(id: string): Promise<HostApplication | null> {
  const c = await context();
  if (c.mode !== 'supabase' || !c.user || !/^[0-9a-f-]{36}$/i.test(id)) return null;
  const client = await supabase();
  const { data, error } = await client.rpc('prelaunch_application', { application_id: id });
  if (error) throw databaseFailure(error);
  if (!data) return null;
  const application = data as HostApplication;
  application.details.photos = await Promise.all(
    (application.details.photos || []).map(async (photo) => {
      const { data } = await client.storage.from('charger-drafts').createSignedUrl(photo.key, 600);
      return { key: photo.key, ...(data?.signedUrl ? { url: data.signedUrl } : {}) };
    }),
  );
  return application;
}
