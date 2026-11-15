import { beforeEach, describe, expect, it, vi } from 'vitest';
import { demoListings } from '../src/lib/fixtures';
import { getDiscoverySnapshot, getPublicListings, getSnapshot } from '../src/lib/server/repository';

const backend = vi.hoisted(() => ({
  user: null as { id: string; role: string } | null,
  rpc: vi.fn(),
  from: vi.fn(),
  select: vi.fn(),
  eq: vi.fn(),
  limit: vi.fn(),
  sign: vi.fn(),
}));
vi.mock('@/lib/server/context', () => ({
  context: async () => ({ mode: 'supabase', user: backend.user }),
  supabase: async () => ({
    rpc: backend.rpc,
    from: backend.from,
    storage: { from: () => ({ createSignedUrls: backend.sign }) },
  }),
}));
vi.mock('@/lib/server/demo-store', () => ({ openDemoStore: vi.fn() }));
beforeEach(() => {
  backend.user = null;
  for (const mock of [
    backend.rpc,
    backend.from,
    backend.select,
    backend.eq,
    backend.limit,
    backend.sign,
  ])
    mock.mockReset();
  backend.from.mockReturnValue({ select: backend.select });
  backend.select.mockReturnValue({ eq: backend.eq });
  backend.eq.mockReturnValue({ limit: backend.limit });
  backend.limit.mockResolvedValue({ data: [], error: null });
  backend.sign.mockResolvedValue({ data: [], error: null });
});
describe('bounded Supabase discovery and photo reads', () => {
  it('does not fetch public results, private dashboards or photos before anonymous discovery requests its page', async () => {
    expect(await getDiscoverySnapshot()).toMatchObject({
      mode: 'supabase',
      listings: [],
      savedIds: [],
    });
    expect(backend.rpc).not.toHaveBeenCalled();
    expect(backend.from).not.toHaveBeenCalled();
    expect(backend.sign).not.toHaveBeenCalled();
  });
  it('loads only owner-filtered saved IDs for authenticated discovery', async () => {
    backend.user = { id: 'owner-id', role: 'driver' };
    backend.limit.mockResolvedValue({ data: [{ listing_id: 'saved-id' }], error: null });
    expect((await getDiscoverySnapshot()).savedIds).toEqual(['saved-id']);
    expect(backend.from).toHaveBeenCalledWith('saved_chargers');
    expect(backend.eq).toHaveBeenCalledWith('user_id', 'owner-id');
    expect(backend.limit).toHaveBeenCalledWith(100);
    expect(backend.rpc).not.toHaveBeenCalled();
    expect(backend.sign).not.toHaveBeenCalled();
  });
  it('does not hide owner-query authorization failures as successful saved state', async () => {
    backend.user = { id: 'owner-id', role: 'driver' };
    backend.limit.mockResolvedValue({ data: null, error: { code: '42501', message: 'denied' } });
    await expect(getDiscoverySnapshot()).rejects.toMatchObject({ status: 403 });
  });
  it('loads only dashboard saves and batches duplicate photo keys under user permissions', async () => {
    backend.user = { id: 'owner-id', role: 'driver' };
    backend.rpc.mockResolvedValue({
      data: {
        applications: [],
        savedIds: ['one', 'two'],
        savedListings: [
          { ...demoListings[0], id: 'one', photoKeys: ['owner/shared.webp', 'owner/hidden.webp'] },
          { ...demoListings[0], id: 'two', photoKeys: ['owner/shared.webp'] },
        ],
      },
      error: null,
    });
    backend.sign.mockResolvedValue({
      data: [
        {
          path: 'owner/shared.webp',
          signedUrl: 'https://storage.example/signed-visible',
          error: null,
        },
        { path: 'owner/hidden.webp', signedUrl: '', error: 'not authorized' },
      ],
      error: null,
    });
    const result = await getSnapshot();
    expect(backend.rpc.mock.calls.map(([name]) => name)).toEqual(['prelaunch_dashboard']);
    expect(backend.sign).toHaveBeenCalledExactlyOnceWith(
      ['owner/shared.webp', 'owner/hidden.webp'],
      600,
    );
    expect(result.listings).toHaveLength(2);
    expect(result.listings[0].image).toBe('https://storage.example/signed-visible');
    expect(result.listings[0]).toMatchObject({
      photos: ['https://storage.example/signed-visible'],
    });
  });
  it('signs only the returned discovery page instead of a separate hundred-listing snapshot', async () => {
    backend.rpc.mockResolvedValue({
      data: {
        listings: [{ ...demoListings[0], photoKeys: ['owner/visible.webp'] }],
        pagination: { page: 3, pageSize: 12, total: 25 },
      },
      error: null,
    });
    backend.sign.mockResolvedValue({
      data: [{ path: 'owner/visible.webp', signedUrl: 'https://storage.example/photo' }],
      error: null,
    });
    const result = await getPublicListings({ page: 3 });
    expect(backend.rpc).toHaveBeenCalledTimes(1);
    expect(backend.rpc).toHaveBeenCalledWith(
      'prelaunch_listings',
      expect.objectContaining({ page_number: 3, page_size: 12 }),
    );
    expect(backend.sign).toHaveBeenCalledExactlyOnceWith(['owner/visible.webp'], 600);
    expect(result.listings).toHaveLength(1);
  });
});
