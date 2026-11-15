import { beforeEach, describe, expect, it, vi } from 'vitest';
import { uploadPhoto } from '../src/lib/server/uploads';
import { limitedBody } from '../src/lib/server/request-security';

const owner = 'a0000000-0000-4000-a000-000000000001';
const reservation = {
  id: 'a0000000-0000-4000-a000-000000000002',
  key: `${owner}/a0000000-0000-4000-a000-000000000003.webp`,
};
const backend = vi.hoisted(() => ({
  rpc: vi.fn(),
  upload: vi.fn(),
  remove: vi.fn(),
  sign: vi.fn(),
  sanitize: vi.fn(),
}));
vi.mock('server-only', () => ({}));
vi.mock('@/lib/server/context', () => ({
  supabase: async () => ({ storage: { from: () => ({ createSignedUrl: backend.sign }) } }),
}));
vi.mock('@/lib/server/privileged', () => ({
  leadServiceClient: () => ({
    rpc: backend.rpc,
    storage: { from: () => ({ upload: backend.upload, remove: backend.remove }) },
  }),
}));
vi.mock('@/lib/server/images', () => ({ sanitizePhoto: backend.sanitize }));
vi.mock('@/lib/server/request-security', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/lib/server/request-security')>();
  return { ...original, limitedBody: vi.fn(original.limitedBody) };
});
function request(size = 10, type = 'image/webp') {
  const form = new FormData();
  form.set('file', new File([new Uint8Array(size)], 'photo.webp', { type }));
  return new Request('https://voltnest.example/api/upload', { method: 'POST', body: form });
}
function calls(action: string) {
  return backend.rpc.mock.calls.filter(([, args]) => args.action_name === action);
}
beforeEach(() => {
  vi.clearAllMocks();
  backend.rpc.mockImplementation(async (_rpc, args) => ({
    data:
      args.action_name === 'reserve'
        ? reservation
        : args.action_name === 'claim_cleanup'
          ? { claims: [] }
          : {},
    error: null,
  }));
  backend.sanitize.mockResolvedValue(Buffer.from('sanitized image'));
  backend.upload.mockResolvedValue({ data: { path: reservation.key }, error: null });
  backend.remove.mockResolvedValue({ data: [], error: null });
  backend.sign.mockResolvedValue({
    data: { signedUrl: 'https://storage.example/photo' },
    error: null,
  });
});

describe('bounded upload admission and reconciliation', () => {
  it('rejects a full account/global quota before reading a body or decoding an image', async () => {
    backend.rpc.mockImplementation(async (_rpc, args) => ({
      data: args.action_name === 'reserve' ? { limited: true } : { claims: [] },
      error: null,
    }));
    await expect(uploadPhoto(request(), owner)).rejects.toMatchObject({ status: 429 });
    expect(limitedBody).not.toHaveBeenCalled();
    expect(backend.sanitize).not.toHaveBeenCalled();
    expect(backend.upload).not.toHaveBeenCalled();
  });
  it('fails closed when the migration RPC is unavailable', async () => {
    backend.rpc.mockResolvedValue({ data: null, error: { code: 'PGRST202' } });
    await expect(uploadPhoto(request(), owner)).rejects.toMatchObject({ status: 503 });
    expect(limitedBody).not.toHaveBeenCalled();
  });
  it('rejects a reservation belonging to a different user', async () => {
    backend.rpc.mockResolvedValue({
      data: { ...reservation, key: reservation.key.replace(owner, reservation.id) },
      error: null,
    });
    await expect(uploadPhoto(request(), owner)).rejects.toMatchObject({ status: 503 });
    expect(limitedBody).not.toHaveBeenCalled();
  });
  it('reserves first, stores only sanitized bytes, finalizes size, and signs with the user client', async () => {
    expect(await uploadPhoto(request(), owner)).toEqual({
      key: reservation.key,
      path: reservation.key,
      url: 'https://storage.example/photo',
    });
    expect(calls('reserve')[0][1].payload).toEqual({ ownerId: owner });
    expect(backend.rpc.mock.invocationCallOrder[1]).toBeLessThan(
      vi.mocked(limitedBody).mock.invocationCallOrder[0],
    );
    expect(backend.upload).toHaveBeenCalledWith(reservation.key, Buffer.from('sanitized image'), {
      contentType: 'image/webp',
      upsert: false,
    });
    expect(calls('finish')[0][1].payload).toEqual({ id: reservation.id, bytes: 15 });
    expect(backend.sign).toHaveBeenCalledWith(reservation.key, 600);
    expect(calls('abandon')).toHaveLength(0);
  });
  it('abandons an oversized body without sanitizing or storing it', async () => {
    const req = new Request('https://voltnest.example/api/upload', {
      method: 'POST',
      headers: { 'Content-Length': String(7 * 1024 * 1024) },
      body: 'x',
    });
    await expect(uploadPhoto(req, owner)).rejects.toMatchObject({ status: 413 });
    expect(calls('abandon')[0][1].payload).toEqual({ id: reservation.id });
    expect(backend.sanitize).not.toHaveBeenCalled();
  });
  it.each(['text/plain', 'image/svg+xml'])(
    'rejects unsupported input %s and keeps a failed attempt recorded',
    async (type) => {
      await expect(uploadPhoto(request(10, type), owner)).rejects.toThrow('JPG, PNG or WebP');
      expect(calls('abandon')).toHaveLength(1);
      expect(backend.upload).not.toHaveBeenCalled();
    },
  );
  it('abandons invalid image decoding without writing an object', async () => {
    backend.sanitize.mockRejectedValue(new Error('cannot decode'));
    await expect(uploadPhoto(request(), owner)).rejects.toThrow('cannot decode');
    expect(calls('abandon')).toHaveLength(1);
    expect(backend.upload).not.toHaveBeenCalled();
  });
  it('rejects output that exceeds the reserved maximum', async () => {
    backend.sanitize.mockResolvedValue(Buffer.alloc(5 * 1024 * 1024 + 1));
    await expect(uploadPhoto(request(), owner)).rejects.toThrow('too large after processing');
    expect(calls('abandon')).toHaveLength(1);
    expect(backend.upload).not.toHaveBeenCalled();
  });
  it('abandons a failed Storage write for later cleanup', async () => {
    backend.upload.mockResolvedValue({ error: { message: 'Storage unavailable' } });
    await expect(uploadPhoto(request(), owner)).rejects.toThrow('Unable to upload');
    expect(calls('abandon')).toHaveLength(1);
    expect(calls('finish')).toHaveLength(0);
  });
  it('does not advertise an object whose finalization failed', async () => {
    backend.rpc.mockImplementation(async (_rpc, args) => ({
      data: args.action_name === 'reserve' ? reservation : { claims: [] },
      error: args.action_name === 'finish' ? { message: 'expired' } : null,
    }));
    await expect(uploadPhoto(request(), owner)).rejects.toMatchObject({ status: 503 });
    expect(calls('abandon')).toHaveLength(1);
    expect(backend.sign).not.toHaveBeenCalled();
  });
  it('retains a finalized object if only user preview signing fails', async () => {
    backend.sign.mockResolvedValue({ data: null, error: { message: 'temporary failure' } });
    await expect(uploadPhoto(request(), owner)).rejects.toThrow('Photo saved');
    expect(calls('finish')).toHaveLength(1);
    expect(calls('abandon')).toHaveLength(0);
  });
  it('deletes only SQL-claimed orphan keys through Storage and acknowledges after deletion', async () => {
    backend.rpc.mockImplementation(async (_rpc, args) => ({
      data:
        args.action_name === 'reserve'
          ? reservation
          : args.action_name === 'claim_cleanup'
            ? { claims: [reservation] }
            : {},
      error: null,
    }));
    await uploadPhoto(request(), owner);
    expect(backend.remove).toHaveBeenCalledWith([reservation.key]);
    expect(calls('ack_cleanup')[0][1].payload).toEqual({ id: reservation.id });
    const ackIndex = backend.rpc.mock.calls.findIndex(
      ([, args]) => args.action_name === 'ack_cleanup',
    );
    expect(backend.remove.mock.invocationCallOrder[0]).toBeLessThan(
      backend.rpc.mock.invocationCallOrder[ackIndex],
    );
  });
  it('leaves a failed deletion charged and unacknowledged for safe retry', async () => {
    backend.rpc.mockImplementation(async (_rpc, args) => ({
      data: args.action_name === 'reserve' ? reservation : { claims: [reservation] },
      error: null,
    }));
    backend.remove.mockResolvedValue({ error: { message: 'unavailable' } });
    await uploadPhoto(request(), owner);
    expect(calls('ack_cleanup')).toHaveLength(0);
  });
  it('never sends malformed cleanup keys to Storage', async () => {
    backend.rpc.mockImplementation(async (_rpc, args) => ({
      data:
        args.action_name === 'reserve'
          ? reservation
          : { claims: [{ ...reservation, key: '../private-data' }] },
      error: null,
    }));
    await uploadPhoto(request(), owner);
    expect(backend.remove).not.toHaveBeenCalled();
  });
  it('bounds a stalled upload stream and reports a timeout rather than empty content', async () => {
    const req = new Request('https://voltnest.example/api/upload', {
      method: 'POST',
      body: new ReadableStream({ start() {} }),
      duplex: 'half',
    } as RequestInit);
    await expect(limitedBody(req, 100, 10)).rejects.toMatchObject({ status: 408 });
  });
});
