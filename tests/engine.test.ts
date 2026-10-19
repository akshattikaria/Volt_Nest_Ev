import { beforeEach, afterEach, describe, it, expect } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { DemoStore } from '../src/lib/server/demo-store';
import { Booking, Payment, User } from '../src/lib/domain';
import { SimulatedGateway } from '../src/lib/server/gateway';
const driver: User = {
    id: 'demo-driver',
    role: 'driver',
    name: 'Driver',
    email: 'driver@example.com',
  },
  host: User = { id: 'demo-host', role: 'host', name: 'Host', email: 'host@example.com' },
  admin: User = { id: 'demo-admin', role: 'admin', name: 'Admin', email: 'admin@example.com' },
  stranger = { ...driver, id: 'other' };
const now = Date.parse('2030-01-01T00:00:00Z'),
  start = '2030-01-02T00:30:00.000Z';
let store: DemoStore, dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'voltnest-'));
  store = new DemoStore(join(dir, 'test.sqlite'));
});
afterEach(() => {
  store.close();
  rmSync(dir, { recursive: true, force: true });
});
function hold(listingId = 'nest-bandra') {
  return store.mutate(driver, 'hold', { listingId, start }, now) as Booking;
}
function pay(b: Booking, kind = 'deposit', outcome = 'success', key = randomUUID()) {
  return store.mutate(
    driver,
    'pay',
    { bookingId: b.id, kind, outcome, idempotencyKey: key },
    now,
  ) as { booking: Booking; payment: Payment; duplicate: boolean };
}
describe('Atomic reservation engine', () => {
  it('holds a slot and rejects an overlap even for another driver', () => {
    const b = hold();
    expect(b.status).toBe('held');
    expect(() => store.mutate(stranger, 'hold', { listingId: 'nest-bandra', start }, now)).toThrow(
      'reserved',
    );
  });
  it('uses a database trigger to guard writes bypassing service validation', () => {
    const b = hold();
    expect(() => store.put('bookings', { ...b, id: randomUUID() })).toThrow('reserved');
  });
  it('expires unpaid holds and makes the same slot available again', () => {
    const b = hold();
    expect(store.snapshot(driver, now + 11 * 60000).bookings[0].status).toBe('expired');
    expect(
      store.mutate(stranger, 'hold', { listingId: 'nest-bandra', start }, now + 11 * 60000),
    ).toBeTruthy();
    expect(() => pay(b)).toThrow();
  });
  it('allows adjacent slots but rejects times outside the schedule', () => {
    hold();
    expect(
      store.mutate(
        stranger,
        'hold',
        { listingId: 'nest-bandra', start: '2030-01-02T02:30:00.000Z' },
        now,
      ),
    ).toBeTruthy();
    expect(() =>
      store.mutate(
        driver,
        'hold',
        { listingId: 'nest-bandra', start: '2030-01-02T00:45:00.000Z' },
        now,
      ),
    ).toThrow('schedule');
  });
  it('requires an approved, available listing and authentication', () => {
    expect(() => hold('nest-review')).toThrow('bookable');
    expect(() => store.mutate(null, 'hold', { listingId: 'nest-bandra', start }, now)).toThrow(
      'sign in',
    );
    store.mutate(host, 'toggle_listing', { id: 'nest-bandra' }, now);
    expect(() => hold()).toThrow('bookable');
  });
  it('prevents real concurrent processes from reserving the same slot', async () => {
    store.close();
    const children = [1, 2].map(() =>
      fork(join(process.cwd(), 'tests/reserve.worker.ts'), [join(dir, 'test.sqlite'), start], {
        execArgv: ['--import', 'tsx'],
        stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
      }),
    );
    const results = children.map(
      (child) =>
        new Promise<{ ok: boolean; error?: string }>((resolve, reject) => {
          child.once('error', reject);
          child.on('message', (message) => {
            const m = message as { ready?: boolean; ok: boolean; error?: string };
            if (!m.ready) resolve(m);
          });
        }),
    );
    await Promise.all(
      children.map(
        (child) => new Promise<void>((resolve) => child.once('message', () => resolve())),
      ),
    );
    for (const child of children) child.send('reserve');
    const values = await Promise.all(results);
    expect(values.filter((v) => v.ok)).toHaveLength(1);
    expect(values.find((v) => !v.ok)?.error).toContain('reserved');
    await Promise.all(
      children.map(
        (child) =>
          new Promise<void>((resolve) =>
            child.exitCode !== null ? resolve() : child.once('exit', () => resolve()),
          ),
      ),
    );
    store = new DemoStore(join(dir, 'test.sqlite'));
  });
});
describe('Payments, lifecycle and ledger', () => {
  it('records failed and cancelled payments without confirming a reservation', () => {
    const b = hold();
    expect(pay(b, 'deposit', 'failed').booking.status).toBe('held');
    expect(pay(b, 'deposit', 'cancelled').booking.paymentStatus).toBe('unpaid');
    expect(store.snapshot(driver, now).ledger).toHaveLength(0);
  });
  it('is idempotent for duplicate payment callbacks and refuses different reused requests', () => {
    const b = hold(),
      key = randomUUID();
    pay(b, 'deposit', 'success', key);
    expect(pay(b, 'deposit', 'success', key).duplicate).toBe(true);
    expect(store.snapshot(driver, now).payments).toHaveLength(1);
    expect(store.snapshot(driver, now).ledger).toHaveLength(1);
    expect(() => pay(b, 'balance', 'success', key)).toThrow('different request');
  });
  it('requires deposit before balance and full payment before check-in', () => {
    const b = hold();
    expect(() => pay(b, 'balance')).toThrow('confirmed');
    pay(b);
    expect(() =>
      store.mutate(
        host,
        'check_in',
        { bookingId: b.id, code: b.checkInCode, simulateArrival: true },
        now,
      ),
    ).toThrow('full payment');
  });
  it('rejects forged callback signatures and altered payment amounts', () => {
    const g = new SimulatedGateway(),
      r = { bookingId: 'b', amount: 6000, idempotencyKey: 'test-key', outcome: 'success' as const },
      e = g.checkout(r);
    expect(() => g.verify(e.body, 'bad', r)).toThrow('signature');
    expect(() => g.verify(e.body, e.signature, { ...r, amount: 1 })).toThrow('match');
  });
  it('enforces valid session transitions, code verification, and completion accounting', () => {
    const b = hold();
    pay(b);
    pay(b, 'balance');
    expect(() => store.mutate(driver, 'complete', { bookingId: b.id }, now)).toThrow('owner');
    expect(() => store.mutate(host, 'complete', { bookingId: b.id }, now)).toThrow('active');
    expect(() =>
      store.mutate(
        host,
        'check_in',
        { bookingId: b.id, code: 'wrong', simulateArrival: true },
        now,
      ),
    ).toThrow('match');
    expect(() =>
      store.mutate(host, 'check_in', { bookingId: b.id, code: b.checkInCode }, now),
    ).toThrow('reserved time');
    store.mutate(
      host,
      'check_in',
      { bookingId: b.id, code: b.checkInCode, simulateArrival: true },
      now,
    );
    store.mutate(host, 'start_session', { bookingId: b.id }, now);
    const complete = store.mutate(host, 'complete', { bookingId: b.id }, now) as Booking;
    expect(complete.status).toBe('completed');
    const ledger = store.snapshot(host, now).ledger;
    expect(ledger.find((e) => e.kind === 'host_earning')?.amount).toBe(17600);
    expect(ledger.find((e) => e.kind === 'commission')?.amount).toBe(2400);
    expect(() => store.mutate(host, 'complete', { bookingId: b.id }, now)).toThrow();
  });
  it('waits for manual host approval, refunds rejection, and releases the slot', () => {
    const b = hold('nest-pune');
    expect(pay(b).booking.status).toBe('pending_approval');
    expect(() => pay(b, 'balance')).toThrow('confirmed');
    const result = store.mutate(host, 'reject', { bookingId: b.id }, now) as Booking;
    expect(result.paymentStatus).toBe('refunded');
    expect(store.snapshot(driver, now).ledger.find((e) => e.kind === 'refund')?.amount).toBe(
      -b.deposit,
    );
    expect(hold('nest-pune').id).not.toBe(b.id);
  });
  it('accepts only a pending request by its host', () => {
    const b = hold('nest-pune');
    pay(b);
    expect(() => store.mutate(stranger, 'accept', { bookingId: b.id }, now)).toThrow('owner');
    expect((store.mutate(host, 'accept', { bookingId: b.id }, now) as Booking).status).toBe(
      'confirmed',
    );
  });
  it('fully refunds early cancellation and retains only the deposit for late cancellation', () => {
    const b = hold();
    pay(b);
    pay(b, 'balance');
    store.mutate(driver, 'cancel', { bookingId: b.id }, Date.parse(start) - 3600000);
    expect(store.snapshot(driver, now).ledger.find((e) => e.kind === 'refund')?.amount).toBe(
      -14000,
    );
    expect(() => store.mutate(driver, 'cancel', { bookingId: b.id }, now)).toThrow('cannot');
  });
  it('fully refunds host failure and early driver cancellation', () => {
    for (const action of ['host_failure', 'cancel']) {
      const b = hold();
      pay(b);
      pay(b, 'balance');
      store.mutate(action === 'cancel' ? driver : host, action, { bookingId: b.id }, now);
      expect(
        store
          .snapshot(driver, now)
          .ledger.filter((e) => e.bookingId === b.id && e.kind === 'refund')[0].amount,
      ).toBe(-20000);
    }
  });
  it('does not allow no-show before grace period and refunds a paid balance afterwards', () => {
    const b = hold();
    pay(b);
    pay(b, 'balance');
    expect(() => store.mutate(host, 'no_show', { bookingId: b.id }, now)).toThrow('grace');
    store.mutate(host, 'no_show', { bookingId: b.id }, Date.parse(start) + 16 * 60000);
    expect(store.snapshot(driver, now).bookings[0].status).toBe('no_show');
    expect(store.snapshot(driver, now).ledger.find((e) => e.kind === 'refund')?.amount).toBe(
      -14000,
    );
  });
});
describe('Authorization, privacy and waitlist', () => {
  it('prevents other users from paying or cancelling and hides their bookings', () => {
    const b = hold();
    expect(store.snapshot(stranger, now).bookings).toHaveLength(0);
    for (const action of ['cancel', 'pay'])
      expect(() => store.mutate(stranger, action, { bookingId: b.id }, now)).toThrow(
        'another driver',
      );
    expect(store.snapshot(host, now).bookings[0].checkInCode).toBe('');
  });
  it('rejects listing edits, pauses and moderation by unauthorized actors', () => {
    expect(() => store.mutate(driver, 'toggle_listing', { id: 'nest-bandra' }, now)).toThrow(
      'owner',
    );
    expect(() =>
      store.mutate(host, 'moderate', { id: 'nest-review', status: 'approved' }, now),
    ).toThrow('Administrator');
    store.mutate(admin, 'moderate', { id: 'nest-review', status: 'approved' }, now);
    expect(store.snapshot(driver, now).listings.some((l) => l.id === 'nest-review')).toBe(true);
  });
  it('deduplicates waitlist and reveals emails only to administrators', () => {
    const value = {
      email: 'test@example.com',
      city: 'Pune',
      interest: 'both',
      vehicle: 'car',
      consent: true,
      website: '',
    };
    store.mutate(null, 'waitlist', value, now);
    store.mutate(null, 'waitlist', value, now);
    expect(store.snapshot(admin, now).waitlist).toHaveLength(1);
    expect(store.snapshot(driver, now).waitlist).toHaveLength(0);
  });
  it('enforces a waitlist submission rate cap', () => {
    for (let i = 0; i < 10; i++)
      store.mutate(
        null,
        'waitlist',
        {
          email: `${i}@example.com`,
          city: 'Pune',
          interest: 'host',
          vehicle: 'none',
          consent: true,
          website: '',
          rateKey: 'test',
        },
        now,
      );
    expect(() =>
      store.mutate(
        null,
        'waitlist',
        {
          email: 'next@example.com',
          city: 'Pune',
          interest: 'host',
          vehicle: 'none',
          consent: true,
          website: '',
          rateKey: 'test',
        },
        now,
      ),
    ).toThrow('hour');
  });
});

describe('Policy and moderation regressions', () => {
  it('lets a fully prepaid reservation check in without a zero-value balance payment', () => {
    const b = hold();
    b.deposit = b.total;
    b.depositPercent = 100;
    store.put('bookings', b);
    expect(pay(b).booking.paymentStatus).toBe('paid');
    expect(() => pay(b, 'balance')).toThrow();
    expect(
      store.mutate(
        host,
        'check_in',
        { bookingId: b.id, code: b.checkInCode, simulateArrival: true },
        now,
      ),
    ).toBeTruthy();
  });
  it('keeps a disabled listing visible to its booked driver so cancellation remains possible', () => {
    const b = hold();
    pay(b);
    store.mutate(admin, 'moderate', { id: b.listingId, status: 'disabled' }, now);
    expect(store.snapshot(driver, now).listings.some((l) => l.id === b.listingId)).toBe(true);
    expect(store.snapshot(stranger, now).listings.some((l) => l.id === b.listingId)).toBe(false);
    expect((store.mutate(driver, 'cancel', { bookingId: b.id }, now) as Booking).status).toBe(
      'cancelled',
    );
  });
});
