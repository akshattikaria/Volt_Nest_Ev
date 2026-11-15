import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { mkdtempSync, rmSync, writeFileSync, existsSync, statSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { fork, type ChildProcess } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import {
  DemoResources,
  demoResourcePolicy,
  demoSourceKey,
  type DemoResourcePolicy,
} from '../src/lib/server/demo-resources';
import { openDemoStore } from '../src/lib/server/demo-store';

const jar = vi.hoisted(() => ({ value: '', set: vi.fn() }));
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: () => (jar.value ? { value: jar.value } : undefined),
    set: (name: string, value: string, options: unknown) => {
      jar.value = value;
      jar.set(name, value, options);
    },
  }),
}));
import {
  context,
  encodeSession,
  ensureDemoWorkspace,
  setDemoRole,
} from '../src/lib/server/context';

const MiB = 1024 * 1024;
let root: string;
let clock: number;
const children: ChildProcess[] = [];
const policy: DemoResourcePolicy = {
  maxWorkspaces: 2,
  workspaceBytes: MiB,
  totalBytes: 32 * MiB,
  ttlHours: 1,
  sourcePerHour: 10,
  globalPerHour: 20,
};
const manager = (override: Partial<DemoResourcePolicy> = {}) =>
  new DemoResources(root, { ...policy, ...override }, () => clock);

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'voltnest-resource-'));
  clock = Date.now();
  jar.value = '';
  jar.set.mockClear();
  vi.stubEnv('DEMO_DATA_DIR', root);
  vi.stubEnv('APP_MODE', 'demo');
  vi.stubEnv('DEMO_TRUST_PROXY', 'false');
});
afterEach(() => {
  for (const child of children.splice(0)) child.kill();
  vi.unstubAllEnvs();
  rmSync(root, { recursive: true, force: true });
});

describe('bounded demo workspaces', () => {
  it('reuses an existing allocation without extending TTL or consuming another creation', () => {
    const resources = manager({ sourcePerHour: 1 });
    const first = resources.allocate('source');
    clock += 60_000;
    expect(resources.allocate('source', first.id)).toEqual(first);
    expect(() => resources.allocate('source')).toThrow('Too many');
  });

  it('enforces source, global creation and total workspace limits independently', () => {
    const limited = manager({ sourcePerHour: 1, globalPerHour: 2 });
    limited.allocate('one');
    expect(() => limited.allocate('one')).toThrow('Too many');
    limited.allocate('two');
    expect(() => limited.allocate('three')).toThrow('Too many');
    expect(() => manager().allocate('three')).toThrow('capacity');
  });

  it('reserves database, rollback journal and registry capacity before allocating', () => {
    const resources = manager({ totalBytes: 20 * MiB });
    resources.allocate('one');
    expect(() => resources.allocate('two')).toThrow('capacity');
  });

  it('counts unmanaged UUID files toward both budgets and never removes them', () => {
    const legacy = join(root, `${randomUUID()}.sqlite`);
    writeFileSync(legacy, Buffer.alloc(128));
    const resources = manager({ maxWorkspaces: 1 });
    expect(() => resources.allocate('one')).toThrow('capacity');
    clock += 48 * 60 * 60_000;
    resources.cleanup();
    expect(existsSync(legacy)).toBe(true);
    expect(() =>
      manager({ totalBytes: 20 * MiB, workspaceBytes: 2 * MiB }).allocate('one'),
    ).toThrow('capacity');
  });

  it('removes expired managed files and their sidecars, preserving unrelated files', () => {
    const resources = manager();
    const allocation = resources.allocate('source');
    for (const suffix of ['', '-journal', '-wal', '-shm'])
      writeFileSync(join(root, `${allocation.id}.sqlite${suffix}`), 'demo');
    writeFileSync(join(root, 'notes.txt'), 'keep');
    clock += 2 * 60 * 60_000;
    expect(resources.active(allocation.id)).toBe(false);
    resources.cleanup();
    for (const suffix of ['', '-journal', '-wal', '-shm'])
      expect(existsSync(join(root, `${allocation.id}.sqlite${suffix}`))).toBe(false);
    expect(existsSync(join(root, 'notes.txt'))).toBe(true);
    expect(resources.allocate('source').id).not.toBe(allocation.id);
  });

  it('does not clean a live leased file even after expiry and rejects concurrent use', () => {
    const resources = manager();
    const allocation = resources.allocate('source');
    const lease = resources.acquire(allocation.id);
    writeFileSync(lease.path, 'active');
    expect(() => resources.acquire(allocation.id)).toThrow('busy');
    clock += 2 * 60 * 60_000;
    resources.cleanup();
    expect(existsSync(lease.path)).toBe(true);
    expect(() => resources.acquire(allocation.id)).toThrow('expired');
    lease.release();
    lease.release();
    resources.cleanup();
    expect(existsSync(lease.path)).toBe(false);
  });

  it('fails closed on a symlink instead of deleting its target', () => {
    const resources = manager();
    const allocation = resources.allocate('source');
    const target = join(root, 'keep.txt');
    writeFileSync(target, 'keep');
    symlinkSync(target, join(root, `${allocation.id}.sqlite`));
    clock += 2 * 60 * 60_000;
    expect(() => resources.cleanup()).toThrow('operator attention');
    expect(existsSync(target)).toBe(true);
  });

  it('serializes competing allocation processes so the last available slot has one winner', async () => {
    const testPolicy = { ...policy, maxWorkspaces: 1 };
    const workers = [1, 2].map(() =>
      fork(
        join(process.cwd(), 'tests/demo-resources.worker.ts'),
        [root, JSON.stringify(testPolicy)],
        {
          execArgv: ['--import', 'tsx'],
          stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
        },
      ),
    );
    children.push(...workers);
    const results = workers.map(
      (child) =>
        new Promise<{ ok: boolean }>((resolve, reject) => {
          child.once('error', reject);
          child.on('message', (raw) => {
            const message = raw as { ready?: boolean; ok: boolean };
            if (!message.ready) resolve(message);
          });
        }),
    );
    await Promise.all(
      workers.map(
        (child) => new Promise<void>((resolve) => child.once('message', () => resolve())),
      ),
    );
    workers.forEach((child) => child.send('allocate'));
    expect((await Promise.all(results)).filter((result) => result.ok)).toHaveLength(1);
  });

  it('bounds actual SQLite growth, uses bounded journaling and releases its runtime lease', () => {
    vi.stubEnv('DEMO_WORKSPACE_MAX_BYTES', String(256 * 1024));
    const allocation = new DemoResources().allocate('source');
    const store = openDemoStore(allocation.id);
    expect(store.db.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'delete' });
    expect(store.db.prepare('PRAGMA max_page_count').get()).toEqual({ max_page_count: 64 });
    expect(() =>
      store.db.exec('CREATE TABLE big(x BLOB); INSERT INTO big VALUES(zeroblob(1048576));'),
    ).toThrow(/full/);
    expect(() => openDemoStore(allocation.id)).toThrow('busy');
    store.close();
    store.close();
    expect(statSync(join(root, `${allocation.id}.sqlite`)).size).toBeLessThanOrEqual(256 * 1024);
    const reopened = openDemoStore(allocation.id);
    reopened.close();
  });

  it('releases a lease if a corrupt workspace cannot be opened', () => {
    const allocation = new DemoResources().allocate('source');
    writeFileSync(join(root, `${allocation.id}.sqlite`), 'not a database');
    expect(() => openDemoStore(allocation.id)).toThrow();
    const lease = new DemoResources().acquire(allocation.id);
    lease.release();
  });

  it('uses a shared source unless a trusted overwritten proxy header is explicitly configured', () => {
    const one = new Request('https://example.invalid', {
      headers: { 'x-forwarded-for': 'attacker, 203.0.113.1' },
    });
    const two = new Request('https://example.invalid', {
      headers: { 'x-forwarded-for': 'other, 203.0.113.2' },
    });
    expect(demoSourceKey(one, 'secret')).toBe(demoSourceKey(two, 'secret'));
    vi.stubEnv('DEMO_TRUST_PROXY', 'true');
    expect(demoSourceKey(one, 'secret')).not.toBe(demoSourceKey(two, 'secret'));
    expect(demoSourceKey(one, 'secret')).toMatch(/^[a-f0-9]{64}$/);
  });

  it('retains production budget defaults and rejects unbounded or malformed settings', () => {
    expect(demoResourcePolicy({ NODE_ENV: 'production' })).toMatchObject({
      maxWorkspaces: 64,
      workspaceBytes: MiB,
      totalBytes: 160 * MiB,
      sourcePerHour: 20,
      globalPerHour: 60,
    });
    for (const value of ['NaN', '0', '-1', '1.5', '100000000'])
      expect(() => demoResourcePolicy({ DEMO_MAX_WORKSPACES: value })).toThrow();
  });
});

describe('demo cookie admission', () => {
  it('allocates before issuing the cookie and role switching preserves its workspace and remaining TTL', async () => {
    const first = await setDemoRole('driver');
    expect(new DemoResources().active(first.workspace)).toBe(true);
    expect(jar.set.mock.calls[0][2]).toMatchObject({ httpOnly: true, sameSite: 'lax', path: '/' });
    expect(jar.set.mock.calls[0][2].maxAge).toBeLessThanOrEqual(24 * 60 * 60);
    expect(jar.set.mock.calls[0][2].maxAge).toBeGreaterThan(23 * 60 * 60);
    expect((await setDemoRole('host')).workspace).toBe(first.workspace);
    expect((await context()).user?.role).toBe('host');
  });

  it('retires a signed pre-registry cookie and allocates the visitor through the same budgets', async () => {
    const oldId = randomUUID();
    jar.value = encodeSession({ workspace: oldId, role: 'driver' });
    expect((await context()).user).toBeNull();
    await ensureDemoWorkspace();
    expect((await context()).workspace).not.toBe(oldId);
    expect((await context()).user).toBeNull();
  });

  it('does not mint new cookies when global capacity is exhausted', async () => {
    vi.stubEnv('DEMO_MAX_WORKSPACES', '1');
    await setDemoRole('driver');
    jar.value = '';
    jar.set.mockClear();
    await expect(setDemoRole('host')).rejects.toThrow('capacity');
    expect(jar.set).not.toHaveBeenCalled();
  });

  it('rejects a registry-expired session even when the signed cookie is replayed', async () => {
    const session = await setDemoRole('driver');
    const registry = new DatabaseSync(join(root, '.demo-resources.sqlite'));
    registry
      .prepare('UPDATE workspaces SET expires=? WHERE id=?')
      .run(Date.now() - 1, session.workspace);
    registry.close();
    expect((await context()).workspace).toBeNull();
    expect((await context()).user).toBeNull();
  });
});
