import { createHmac, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { chmodSync, existsSync, lstatSync, mkdirSync, readdirSync, unlinkSync } from 'node:fs';
import { join } from 'node:path';
import { DomainError } from '../domain';

const MiB = 1024 * 1024;
const hour = 60 * 60 * 1000;
const workspaceId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
export type DemoResourcePolicy = {
  maxWorkspaces: number;
  workspaceBytes: number;
  totalBytes: number;
  ttlHours: number;
  sourcePerHour: number;
  globalPerHour: number;
};
function integer(value: string | undefined, fallback: number, min: number, max: number) {
  if (value === undefined || value === '') return fallback;
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < min || n > max)
    throw new Error('Invalid demo resource limit configuration');
  return n;
}
export function demoResourcePolicy(
  env: Record<string, string | undefined> = process.env,
): DemoResourcePolicy {
  const publicDemo = env.NODE_ENV === 'production' || env.PUBLIC_DEMO === 'true';
  return {
    maxWorkspaces: integer(env.DEMO_MAX_WORKSPACES, 64, 1, 512),
    workspaceBytes: integer(env.DEMO_WORKSPACE_MAX_BYTES, MiB, 256 * 1024, 16 * MiB),
    totalBytes: integer(env.DEMO_TOTAL_MAX_BYTES, 160 * MiB, 20 * MiB, 1024 * MiB),
    ttlHours: integer(env.DEMO_WORKSPACE_TTL_HOURS, 24, 1, 168),
    sourcePerHour: integer(env.DEMO_SOURCE_CREATIONS_PER_HOUR, publicDemo ? 20 : 120, 1, 1000),
    globalPerHour: integer(env.DEMO_GLOBAL_CREATIONS_PER_HOUR, publicDemo ? 60 : 240, 1, 2000),
  };
}
export function demoDataRoot() {
  return process.env.DEMO_DATA_DIR ?? join(process.cwd(), '.data');
}
/** Only trust a source header when the operator has confirmed their proxy overwrites it. */
export function demoSourceKey(request: Request | undefined, signingSecret: string) {
  const source =
    process.env.DEMO_TRUST_PROXY === 'true'
      ? request?.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown'
      : 'unknown';
  return createHmac('sha256', signingSecret).update(source.slice(0, 200)).digest('hex');
}
type Workspace = { id: string; expires: number; reserved: number };
type Lease = { workspace: string; token: string; pid: number };
function processAlive(pid: number) {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    return (error as NodeJS.ErrnoException).code !== 'ESRCH';
  }
}

/** One local registry serializes allocation, pruning and leases across Node processes. */
export class DemoResources {
  constructor(
    readonly root = demoDataRoot(),
    readonly policy = demoResourcePolicy(),
    readonly now: () => number = Date.now,
  ) {}

  private transaction<T>(run: (db: DatabaseSync) => T): T {
    mkdirSync(this.root, { recursive: true, mode: 0o700 });
    if (!lstatSync(this.root).isDirectory()) throw new Error('Invalid demo data directory');
    const path = join(this.root, '.demo-resources.sqlite');
    if (existsSync(path) && !lstatSync(path).isFile()) throw new Error('Invalid demo registry');
    const db = new DatabaseSync(path);
    chmodSync(path, 0o600);
    try {
      db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=DELETE; PRAGMA max_page_count=2048;
        CREATE TABLE IF NOT EXISTS workspaces(id TEXT PRIMARY KEY,expires INTEGER NOT NULL,reserved INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS leases(workspace TEXT PRIMARY KEY,token TEXT NOT NULL,pid INTEGER NOT NULL);
        CREATE TABLE IF NOT EXISTS creations(id INTEGER PRIMARY KEY,source TEXT NOT NULL,created INTEGER NOT NULL);
        CREATE INDEX IF NOT EXISTS creations_time ON creations(created);`);
      db.exec('BEGIN IMMEDIATE');
      try {
        const result = run(db);
        db.exec('COMMIT');
        return result;
      } catch (error) {
        db.exec('ROLLBACK');
        throw error;
      }
    } finally {
      db.close();
    }
  }

  private fileBytes(id: string) {
    let bytes = 0;
    for (const suffix of ['', '-wal', '-shm', '-journal']) {
      const path = join(this.root, `${id}.sqlite${suffix}`);
      if (!existsSync(path)) continue;
      const info = lstatSync(path);
      if (!info.isFile()) throw new DomainError('Demo storage requires operator attention', 503);
      bytes += info.size;
    }
    return bytes;
  }

  private prune(db: DatabaseSync) {
    for (const lease of db.prepare('SELECT * FROM leases').all() as Lease[]) {
      // Never reap a lease merely because a timeout elapsed while its process is alive.
      if (!processAlive(lease.pid)) db.prepare('DELETE FROM leases WHERE token=?').run(lease.token);
    }
    const expired = db
      .prepare(
        'SELECT * FROM workspaces WHERE expires<=? AND id NOT IN (SELECT workspace FROM leases)',
      )
      .all(this.now()) as Workspace[];
    for (const item of expired) {
      if (!workspaceId.test(item.id)) throw new Error('Invalid managed workspace');
      this.fileBytes(item.id); // Refuse symlinks or nonregular files before deleting anything.
      for (const suffix of ['', '-wal', '-shm', '-journal']) {
        const path = join(this.root, `${item.id}.sqlite${suffix}`);
        if (existsSync(path)) unlinkSync(path);
      }
      db.prepare('DELETE FROM workspaces WHERE id=?').run(item.id);
    }
    db.prepare('DELETE FROM creations WHERE created<=?').run(this.now() - hour);
  }

  private budgetUsed(db: DatabaseSync) {
    const managed = db.prepare('SELECT * FROM workspaces').all() as Workspace[];
    const ids = new Set(managed.map((item) => item.id));
    let bytes = managed.reduce(
      (total, item) => total + Math.max(item.reserved, this.fileBytes(item.id)),
      0,
    );
    let count = managed.length;
    // Existing unregistered demo files are preserved and count against the budget.
    for (const filename of readdirSync(this.root)) {
      const match = filename.match(/^([0-9a-f-]{36})\.sqlite$/);
      if (match && workspaceId.test(match[1]) && !ids.has(match[1])) {
        bytes += this.fileBytes(match[1]);
        count++;
      }
    }
    // Bound the registry itself to 8 MiB, and reserve another 8 MiB for its rollback journal.
    return { bytes: bytes + 16 * MiB, count };
  }

  active(id: string) {
    if (!workspaceId.test(id) || !existsSync(join(this.root, '.demo-resources.sqlite')))
      return false;
    return this.transaction((db) => {
      const item = db.prepare('SELECT expires FROM workspaces WHERE id=?').get(id) as
        { expires: number } | undefined;
      return !!item && item.expires > this.now();
    });
  }

  allocate(source: string, existing?: string | null) {
    source = source.slice(0, 200);
    return this.transaction((db) => {
      this.prune(db);
      if (existing && workspaceId.test(existing)) {
        const item = db.prepare('SELECT * FROM workspaces WHERE id=?').get(existing) as
          Workspace | undefined;
        if (item && item.expires > this.now()) return item;
      }
      const global = db.prepare('SELECT count(*) AS count FROM creations').get() as {
        count: number;
      };
      const perSource = db
        .prepare('SELECT count(*) AS count FROM creations WHERE source=?')
        .get(source) as { count: number };
      if (global.count >= this.policy.globalPerHour || perSource.count >= this.policy.sourcePerHour)
        throw new DomainError('Too many new demo sessions. Please try again later.', 429);
      const used = this.budgetUsed(db);
      // DELETE journaling can temporarily require one full copy of the bounded database.
      const reserved = 2 * this.policy.workspaceBytes + 64 * 1024;
      if (used.count >= this.policy.maxWorkspaces || used.bytes + reserved > this.policy.totalBytes)
        throw new DomainError('The demo is at capacity. Please try again later.', 503);
      const item: Workspace = {
        id: randomUUID(),
        expires: this.now() + this.policy.ttlHours * hour,
        reserved,
      };
      db.prepare('INSERT INTO workspaces VALUES (?,?,?)').run(item.id, item.expires, item.reserved);
      db.prepare('INSERT INTO creations(source,created) VALUES (?,?)').run(source, this.now());
      return item;
    });
  }

  acquire(id: string) {
    if (!workspaceId.test(id)) throw new DomainError('Invalid demo workspace');
    const token = randomUUID();
    this.transaction((db) => {
      this.prune(db);
      const item = db.prepare('SELECT * FROM workspaces WHERE id=?').get(id) as
        Workspace | undefined;
      if (!item || item.expires <= this.now())
        throw new DomainError('This demo session expired. Choose a new demo account.', 401);
      if (db.prepare('SELECT 1 FROM leases WHERE workspace=?').get(id))
        throw new DomainError('The demo is busy. Please retry shortly.', 429);
      if (this.budgetUsed(db).bytes > this.policy.totalBytes || this.fileBytes(id) > item.reserved)
        throw new DomainError('Demo storage is at capacity. Please try again later.', 503);
      db.prepare('INSERT INTO leases VALUES (?,?,?)').run(id, token, process.pid);
    });
    let released = false;
    return {
      path: join(this.root, `${id}.sqlite`),
      maxBytes: this.policy.workspaceBytes,
      release: () => {
        if (released) return;
        this.transaction((db) => db.prepare('DELETE FROM leases WHERE token=?').run(token));
        released = true;
      },
    };
  }

  cleanup() {
    this.transaction((db) => this.prune(db));
  }
}
