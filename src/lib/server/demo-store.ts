import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import {
  Booking,
  DomainError,
  History,
  Ledger,
  Listing,
  Payment,
  POLICY,
  Snapshot,
  User,
  Waitlist,
  listingSchema,
  occupiesSlot,
  pricing,
  refundAmount,
  slotAvailable,
  validateSlot,
  waitlistSchema,
} from '../domain';
import { demoListings } from '../fixtures';
import { SimulatedGateway } from './gateway';
import { DemoResources } from './demo-resources';
export type Actor = User | null;
export class DemoStore {
  db: DatabaseSync;
  private closed = false;
  constructor(
    path: string,
    private readonly resources?: { maxBytes: number; release: () => void },
  ) {
    this.db = new DatabaseSync(path);
    try {
      this.db.exec('PRAGMA busy_timeout=5000');
      if (resources) {
        const pageSize = (this.db.prepare('PRAGMA page_size').get() as { page_size: number })
          .page_size;
        const maximumPages = Math.floor(resources.maxBytes / pageSize);
        const currentPages = (this.db.prepare('PRAGMA page_count').get() as { page_count: number })
          .page_count;
        if (maximumPages < 1 || currentPages > maximumPages)
          throw new DomainError(
            'Demo storage is at capacity. Choose a new demo session later.',
            503,
          );
        // One runtime lease per file prevents a second writer. DELETE journaling
        // bounds sidecar space; the registry reserves a complete rollback copy.
        this.db.exec(`PRAGMA journal_mode=DELETE; PRAGMA max_page_count=${maximumPages}`);
      } else this.db.exec('PRAGMA journal_mode=WAL');
      this.db.exec(`
 CREATE TABLE IF NOT EXISTS listings(id TEXT PRIMARY KEY,data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS bookings(id TEXT PRIMARY KEY,data TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS bookings_listing ON bookings(json_extract(data,'$.listingId'),json_extract(data,'$.status'));
 CREATE TABLE IF NOT EXISTS payments(id TEXT PRIMARY KEY,data TEXT NOT NULL,idem TEXT UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS ledger(id TEXT PRIMARY KEY,data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS history(id TEXT PRIMARY KEY,data TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS refunds(id TEXT PRIMARY KEY,booking_id TEXT NOT NULL,amount INTEGER NOT NULL,created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS waitlist(id TEXT PRIMARY KEY,data TEXT NOT NULL,email TEXT UNIQUE NOT NULL);
 CREATE TABLE IF NOT EXISTS audit(id TEXT PRIMARY KEY,actor_id TEXT NOT NULL,event TEXT NOT NULL,created_at TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS rate_limits(key TEXT PRIMARY KEY,count INTEGER NOT NULL,window INTEGER NOT NULL);`);
      // Upgrade existing demo files atomically; never leave a gap in their overlap protection.
      this.transaction(() => {
        const version = this.db.prepare('PRAGMA user_version').get() as { user_version: number };
        if (version.user_version < 1) {
          const blocking = (row: 'NEW' | 'b') =>
            `(json_extract(${row}.data,'$.status') IN ('held','pending_approval','confirmed') OR (json_extract(${row}.data,'$.status')='disputed' AND coalesce(json_extract(${row}.data,'$.sessionStatus'),'')<>'completed'))`;
          this.db.exec(`DROP TRIGGER IF EXISTS no_overlap_insert;
 DROP TRIGGER IF EXISTS no_overlap_update;
 CREATE TRIGGER no_overlap_insert BEFORE INSERT ON bookings WHEN ${blocking('NEW')} BEGIN
 SELECT RAISE(ABORT,'Slot is already reserved') WHERE EXISTS(SELECT 1 FROM bookings b WHERE b.id<>NEW.id AND json_extract(b.data,'$.listingId')=json_extract(NEW.data,'$.listingId') AND ${blocking('b')} AND json_extract(b.data,'$.start')<json_extract(NEW.data,'$.end') AND json_extract(b.data,'$.end')>json_extract(NEW.data,'$.start')); END;
 CREATE TRIGGER no_overlap_update BEFORE UPDATE ON bookings WHEN ${blocking('NEW')} BEGIN
 SELECT RAISE(ABORT,'Slot is already reserved') WHERE EXISTS(SELECT 1 FROM bookings b WHERE b.id<>NEW.id AND json_extract(b.data,'$.listingId')=json_extract(NEW.data,'$.listingId') AND ${blocking('b')} AND json_extract(b.data,'$.start')<json_extract(NEW.data,'$.end') AND json_extract(b.data,'$.end')>json_extract(NEW.data,'$.start')); END;
 PRAGMA user_version=1;`);
        }
      });
      if (!this.rows<Listing>('listings').length) {
        const q = this.db.prepare('INSERT OR IGNORE INTO listings VALUES (?,?)');
        this.db.exec('BEGIN IMMEDIATE');
        try {
          for (const l of demoListings) q.run(l.id, JSON.stringify(l));
          this.db.exec('COMMIT');
        } catch (e) {
          this.db.exec('ROLLBACK');
          throw e;
        }
      }
    } catch (error) {
      this.db.close();
      throw error;
    }
  }
  close() {
    if (this.closed) return;
    try {
      this.db.close();
    } finally {
      this.closed = true;
      this.resources?.release();
    }
  }
  rows<T>(table: 'listings' | 'bookings' | 'payments' | 'ledger' | 'history' | 'waitlist'): T[] {
    return (this.db.prepare(`SELECT data FROM ${table}`).all() as { data: string }[]).map(
      (x) => JSON.parse(x.data) as T,
    );
  }
  put<T extends { id: string }>(table: 'listings' | 'bookings' | 'ledger' | 'history', item: T) {
    this.db
      .prepare(
        `INSERT INTO ${table}(id,data) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data`,
      )
      .run(item.id, JSON.stringify(item));
  }
  history(b: Booking, actor: Actor, event: string, now: number) {
    this.put('history', {
      id: randomUUID(),
      bookingId: b.id,
      actorId: actor?.id ?? 'system',
      event,
      createdAt: new Date(now).toISOString(),
    } as History);
  }
  ledger(b: Booking, kind: Ledger['kind'], amount: number, now: number) {
    if (amount === 0) return;
    this.put('ledger', {
      id: randomUUID(),
      bookingId: b.id,
      kind,
      amount,
      createdAt: new Date(now).toISOString(),
    } as Ledger);
  }
  private refund(b: Booking, amount: number, actor: Actor, now: number) {
    if (amount <= 0) return;
    this.ledger(b, 'refund', -amount, now);
    this.db
      .prepare('INSERT INTO refunds VALUES (?,?,?,?)')
      .run(randomUUID(), b.id, amount, new Date(now).toISOString());
    if (amount === (b.paymentStatus === 'paid' ? b.total : b.deposit)) b.paymentStatus = 'refunded';
    this.history(b, actor, `Simulated refund: ${amount} paise`, now);
  }
  /** In-progress checkouts and manual requests cannot survive loss of eligibility. */
  private releaseUnconfirmed(l: Listing, actor: Actor, now: number) {
    if (l.status === 'approved' && l.available) return;
    for (const b of this.rows<Booking>('bookings')) {
      if (b.listingId !== l.id || !['held', 'pending_approval'].includes(b.status)) continue;
      this.refund(b, refundAmount(b, now, true), actor, now);
      b.status = 'cancelled';
      this.put('bookings', b);
      this.history(
        b,
        actor,
        'Charger became unavailable; request cancelled with a full simulated refund',
        now,
      );
    }
  }
  expire(now: number) {
    for (const b of this.rows<Booking>('bookings'))
      if (b.status === 'held' && Date.parse(b.holdUntil) <= now) {
        b.status = 'expired';
        this.put('bookings', b);
        this.history(b, null, 'Unpaid slot hold expired', now);
      }
  }
  transaction<T>(fn: () => T) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const result = fn();
      this.db.exec('COMMIT');
      return result;
    } catch (e) {
      this.db.exec('ROLLBACK');
      throw e;
    }
  }
  snapshot(actor: Actor, now = Date.now()): Snapshot {
    return this.transaction(() => {
      this.expire(now);
      const all = this.rows<Listing>('listings');
      const listings = all.filter(
        (l) =>
          l.status === 'approved' ||
          actor?.role === 'admin' ||
          l.hostId === actor?.id ||
          this.rows<Booking>('bookings').some(
            (b) => b.listingId === l.id && b.driverId === actor?.id,
          ),
      );
      const bookings = this.rows<Booking>('bookings').filter(
        (b) =>
          actor?.role === 'admin' ||
          b.driverId === actor?.id ||
          all.some((l) => l.id === b.listingId && l.hostId === actor?.id),
      );
      const ids = new Set(bookings.map((b) => b.id));
      return {
        listings,
        bookings: bookings.map((b) => ({
          ...b,
          checkInCode: b.driverId === actor?.id ? b.checkInCode : '',
        })),
        payments: this.rows<Payment>('payments').filter((p) => ids.has(p.bookingId)),
        ledger: this.rows<Ledger>('ledger').filter((p) => ids.has(p.bookingId)),
        history: this.rows<History>('history').filter((p) => ids.has(p.bookingId)),
        waitlist: actor?.role === 'admin' ? this.rows<Waitlist>('waitlist') : [],
        user: actor,
        mode: 'demo',
        stats: actor?.role === 'admin' ? { users: 3, hosts: 1 } : null,
      };
    });
  }
  publicAvailability(listingId: string, now = Date.now()) {
    return this.transaction(() => {
      this.expire(now);
      return this.rows<Booking>('bookings')
        .filter((b) => b.listingId === listingId && occupiesSlot(b))
        .map((b) => ({ start: b.start, end: b.end, status: b.status, holdUntil: b.holdUntil }));
    });
  }
  mutate(actor: Actor, action: string, input: Record<string, unknown>, now = Date.now()): unknown {
    return this.transaction(() => {
      this.expire(now);
      const requireUser = () => {
        if (!actor) throw new DomainError('Please sign in first', 401);
        return actor;
      };
      const requireAdmin = () => {
        if (requireUser().role !== 'admin')
          throw new DomainError('Administrator access required', 403);
      };
      const listing = (id: unknown) => {
        const l = this.rows<Listing>('listings').find((l) => l.id === id);
        if (!l) throw new DomainError('Charger not found', 404);
        return l;
      };
      const host = (l: Listing) => {
        if (requireUser().id !== l.hostId)
          throw new DomainError('Only the listing owner can do this', 403);
      };
      if (action === 'waitlist') {
        const v = waitlistSchema.parse(input);
        const old = this.db.prepare('SELECT id FROM waitlist WHERE email=?').get(v.email);
        if (old) return { message: 'You’re on the list. We’ll be in touch.' };
        const rateKey = String(input.rateKey ?? 'local');
        const window = Math.floor(now / 3600000);
        const rate = this.db
          .prepare('SELECT count,window FROM rate_limits WHERE key=?')
          .get(rateKey) as { count: number; window: number } | undefined;
        if (rate && rate.window === window && rate.count >= 10)
          throw new DomainError('Please try again in an hour', 429);
        this.db
          .prepare(
            'INSERT INTO rate_limits VALUES (?,?,?) ON CONFLICT(key) DO UPDATE SET count=excluded.count,window=excluded.window',
          )
          .run(rateKey, rate?.window === window ? rate.count + 1 : 1, window);
        const w: Waitlist = {
          id: randomUUID(),
          email: v.email,
          city: v.city,
          interest: v.interest,
          vehicle: v.vehicle,
          createdAt: new Date(now).toISOString(),
        };
        this.db
          .prepare('INSERT INTO waitlist VALUES (?,?,?)')
          .run(w.id, JSON.stringify(w), w.email);
        return { message: 'You’re on the list. We’ll be in touch.' };
      }
      if (action === 'create_listing' || action === 'edit_listing') {
        const u = requireUser();
        const v = listingSchema.parse(input);
        let l: Listing;
        if (action === 'edit_listing') {
          l = listing(input.id);
          host(l);
          l = { ...l, ...v, status: 'pending' };
        } else {
          l = {
            ...v,
            id: randomUUID(),
            hostId: u.id,
            hostName: u.name,
            status: 'pending',
            available: true,
            createdAt: new Date(now).toISOString(),
          };
        }
        if (v.residential) {
          l.lat = Math.round(v.lat * 100) / 100;
          l.lng = Math.round(v.lng * 100) / 100;
        }
        this.put('listings', l);
        this.releaseUnconfirmed(l, actor, now);
        return l;
      }
      if (action === 'moderate') {
        requireAdmin();
        const l = listing(input.id);
        if (!['approved', 'rejected', 'disabled'].includes(String(input.status)))
          throw new DomainError('Invalid moderation status');
        l.status = input.status as Listing['status'];
        this.put('listings', l);
        this.releaseUnconfirmed(l, actor, now);
        this.db
          .prepare('INSERT INTO audit VALUES (?,?,?,?)')
          .run(randomUUID(), actor!.id, `${l.id}: ${l.status}`, new Date(now).toISOString());
        return l;
      }
      if (action === 'toggle_listing') {
        const l = listing(input.id);
        host(l);
        l.available = !l.available;
        this.put('listings', l);
        this.releaseUnconfirmed(l, actor, now);
        return l;
      }
      if (action === 'hold') {
        const u = requireUser();
        const l = listing(input.listingId);
        if (l.status !== 'approved' || !l.available)
          throw new DomainError('This charger is not bookable');
        const slot = validateSlot(l, String(input.start), now);
        const existing = this.rows<Booking>('bookings').filter((b) => b.listingId === l.id);
        if (!slotAvailable(slot, existing, now))
          throw new DomainError('Someone just reserved this slot. Choose another time.', 409);
        const ownHolds = this.rows<Booking>('bookings').filter(
          (b) => b.driverId === u.id && b.status === 'held',
        ).length;
        if (ownHolds >= 3) throw new DomainError('Finish or cancel an existing checkout first');
        const p = pricing(l.price);
        const id = randomUUID();
        const b: Booking = {
          id,
          reference: `VN-${id.slice(0, 8).toUpperCase()}`,
          driverId: u.id,
          listingId: l.id,
          ...slot,
          status: 'held',
          paymentStatus: 'unpaid',
          sessionStatus: 'not_started',
          total: p.total,
          deposit: p.deposit,
          commission: p.commission,
          depositPercent: POLICY.depositPercent,
          commissionPercent: POLICY.commissionPercent,
          freeCancellationHours: POLICY.freeCancellationHours,
          graceMinutes: POLICY.graceMinutes,
          retainLateDeposit: POLICY.retainLateDeposit,
          holdUntil: new Date(now + POLICY.holdMinutes * 60000).toISOString(),
          checkInCode: String(Math.floor(100000 + Math.random() * 900000)),
          createdAt: new Date(now).toISOString(),
        };
        this.put('bookings', b);
        this.history(b, u, `Slot held for ${POLICY.holdMinutes} minutes`, now);
        return b;
      }
      const b = this.rows<Booking>('bookings').find((b) => b.id === input.bookingId);
      if (!b) throw new DomainError('Booking not found', 404);
      const l = listing(b.listingId);
      const own = () => {
        if (requireUser().id !== b.driverId)
          throw new DomainError('This booking belongs to another driver', 403);
      };
      if (action === 'pay') {
        own();
        const kind = input.kind as Payment['kind'];
        if (!['deposit', 'balance'].includes(kind)) throw new DomainError('Unknown payment stage');
        const idem = String(input.idempotencyKey ?? '');
        if (idem.length < 8 || idem.length > 100)
          throw new DomainError('A payment idempotency key is required');
        const previous = this.rows<Payment>('payments').find((p) => p.idempotencyKey === idem);
        if (previous) {
          if (previous.bookingId !== b.id || previous.kind !== kind)
            throw new DomainError('Payment key was already used for a different request', 409);
          return { booking: b, payment: previous, duplicate: true };
        }
        if (!['success', 'failed', 'cancelled'].includes(String(input.outcome)))
          throw new DomainError('Unknown simulated outcome');
        if (kind === 'deposit' && (b.status !== 'held' || b.paymentStatus !== 'unpaid'))
          throw new DomainError('The checkout expired or the deposit was already paid');
        if (kind === 'balance' && (b.status !== 'confirmed' || b.paymentStatus !== 'deposit_paid'))
          throw new DomainError('The booking must be confirmed with a paid deposit');
        if (l.status !== 'approved' || !l.available)
          throw new DomainError(
            'This charger is no longer bookable. Cancel for a full simulated refund.',
            409,
          );
        if (now >= Date.parse(b.end))
          throw new DomainError(
            'The reserved time has ended. A new payment cannot be accepted.',
            409,
          );
        const amount = kind === 'deposit' ? b.deposit : b.total - b.deposit;
        const gateway = new SimulatedGateway();
        const expected = { bookingId: b.id, amount, idempotencyKey: idem };
        const callback = gateway.checkout({
          ...expected,
          outcome: input.outcome as 'success' | 'failed' | 'cancelled',
        });
        const verified = gateway.verify(callback.body, callback.signature, expected);
        const p: Payment = {
          id: randomUUID(),
          bookingId: b.id,
          kind,
          amount,
          status: verified.status,
          idempotencyKey: idem,
          createdAt: new Date(now).toISOString(),
        };
        this.db.prepare('INSERT INTO payments VALUES (?,?,?)').run(p.id, JSON.stringify(p), idem);
        if (p.status === 'succeeded') {
          if (kind === 'deposit') {
            b.paymentStatus = b.deposit === b.total ? 'paid' : 'deposit_paid';
            b.status = l.manualApproval ? 'pending_approval' : 'confirmed';
          } else b.paymentStatus = 'paid';
          this.ledger(b, kind, p.amount, now);
          this.put('bookings', b);
        }
        this.history(b, actor, `Simulated ${kind} payment ${p.status}`, now);
        return { booking: b, payment: p, duplicate: false };
      }
      const refund = (amount: number) => this.refund(b, amount, actor, now);
      if (action === 'cancel' || action === 'host_failure' || action === 'reject') {
        if (action === 'cancel') own();
        else host(l);
        if (
          !['held', 'pending_approval', 'confirmed'].includes(b.status) ||
          b.sessionStatus !== 'not_started'
        )
          throw new DomainError('This reservation cannot be cancelled now');
        if (action === 'reject' && b.status !== 'pending_approval')
          throw new DomainError('Only pending requests can be rejected');
        refund(
          refundAmount(b, now, action !== 'cancel' || l.status !== 'approved' || !l.available),
        );
        b.status = action === 'reject' ? 'rejected' : 'cancelled';
      } else if (action === 'accept') {
        host(l);
        if (b.status !== 'pending_approval' || !['deposit_paid', 'paid'].includes(b.paymentStatus))
          throw new DomainError('No pending request to accept');
        if (l.status !== 'approved' || !l.available)
          throw new DomainError(
            'This charger is no longer bookable. Reject the request for a full simulated refund.',
            409,
          );
        if (now >= Date.parse(b.end))
          throw new DomainError(
            'The reserved time has ended. Reject the request for a full simulated refund.',
            409,
          );
        b.status = 'confirmed';
      } else if (action === 'check_in') {
        host(l);
        if (
          b.status !== 'confirmed' ||
          b.paymentStatus !== 'paid' ||
          b.sessionStatus !== 'not_started'
        )
          throw new DomainError('A confirmed booking with full payment is required');
        if (input.code !== b.checkInCode) throw new DomainError('That booking code does not match');
        if (
          input.simulateArrival !== true &&
          (now < Date.parse(b.start) - b.graceMinutes * 60000 || now > Date.parse(b.end))
        )
          throw new DomainError(
            'Check in within the reserved time, or use the explicit demo arrival simulation',
          );
        b.sessionStatus = 'checked_in';
      } else if (action === 'start_session') {
        host(l);
        if (b.status !== 'confirmed' || b.sessionStatus !== 'checked_in')
          throw new DomainError('Check the driver in first');
        b.sessionStatus = 'charging';
      } else if (action === 'complete') {
        host(l);
        if (b.status !== 'confirmed' || b.sessionStatus !== 'charging')
          throw new DomainError('Only an active session can be completed');
        b.status = 'completed';
        b.sessionStatus = 'completed';
        this.ledger(b, 'host_earning', b.total - b.commission, now);
        if (b.commission > 0) this.ledger(b, 'commission', b.commission, now);
      } else if (action === 'no_show') {
        host(l);
        if (
          b.status !== 'confirmed' ||
          b.sessionStatus !== 'not_started' ||
          now < Date.parse(b.start) + b.graceMinutes * 60000
        )
          throw new DomainError(
            `No-show is available after the ${b.graceMinutes}-minute grace period`,
          );
        refund(refundAmount(b, now));
        b.status = 'no_show';
      } else if (action === 'dispute') {
        own();
        if (!['confirmed', 'completed'].includes(b.status))
          throw new DomainError('Only confirmed or completed bookings can be disputed');
        b.status = 'disputed';
      } else throw new DomainError('Unknown action');
      this.put('bookings', b);
      this.history(b, actor, `${action}: ${b.status} / ${b.sessionStatus}`, now);
      return b;
    });
  }
}
export function openDemoStore(workspace: string) {
  const lease = new DemoResources().acquire(workspace);
  try {
    return new DemoStore(lease.path, lease);
  } catch (error) {
    lease.release();
    throw error;
  }
}
