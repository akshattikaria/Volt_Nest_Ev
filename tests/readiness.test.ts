import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GET } from '../src/app/api/health/ready/route';

const backend = vi.hoisted(() => ({ mode: 'supabase', rpc: vi.fn(), abort: vi.fn() }));
vi.mock('@/lib/server/context', () => ({
  appMode: () => backend.mode,
  supabase: async () => ({ rpc: backend.rpc }),
}));
beforeEach(() => {
  backend.mode = 'supabase';
  backend.rpc.mockReset().mockReturnValue({ abortSignal: backend.abort });
  backend.abort.mockReset();
});
describe('deployment readiness', () => {
  it('closes traffic when the required migration RPC is absent', async () => {
    backend.abort.mockResolvedValue({ data: null, error: { code: 'PGRST202' } });
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ status: 'unavailable' });
  });
  it.each([
    { schemaVersion: '202610190001', ready: true },
    { schemaVersion: '202611140003', ready: false },
    null,
  ])('rejects incompatible or incomplete capabilities: %j', async (data) => {
    backend.abort.mockResolvedValue({ data, error: null });
    expect((await GET()).status).toBe(503);
  });
  it('requires current capabilities and gives the dependency a bounded deadline', async () => {
    backend.abort.mockResolvedValue({
      data: { schemaVersion: '202611140003', ready: true },
      error: null,
    });
    const response = await GET();
    expect(response.status).toBe(200);
    expect(backend.rpc).toHaveBeenCalledWith('prelaunch_readiness');
    expect(backend.abort).toHaveBeenCalledWith(expect.any(AbortSignal));
    expect(response.headers.get('Cache-Control')).toBe('no-store');
  });
  it('treats backend timeouts as unavailable without exposing details', async () => {
    backend.abort.mockRejectedValue(new Error('private backend error'));
    const response = await GET();
    expect(response.status).toBe(503);
    expect(await response.text()).not.toContain('private backend');
  });
  it.each(['preview', 'demo'])('does not require hosted credentials in %s', async (mode) => {
    backend.mode = mode;
    expect((await GET()).status).toBe(200);
    expect(backend.rpc).not.toHaveBeenCalled();
  });
});
