import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { DemoStore } from '../src/lib/server/demo-store';
import { Booking, Listing, Payment, User, slotAvailable } from '../src/lib/domain';

const driver: User = {
  id: 'demo-driver',
  role: 'driver',
  name: 'Driver',
  email: 'driver@example.invalid',
};
const host: User = { id: 'demo-host', role: 'host', name: 'Host', email: 'host@example.invalid' };
const admin: User = {
  id: 'demo-admin',
  role: 'admin',
  name: 'Admin',
  email: 'admin@example.invalid',
};
const now = Date.parse('2030-01-01T00:00:00Z');
const start = '2030-01-02T00:30:00.000Z';
let store: DemoStore, root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'voltnest-booking-audit-'));
  store = new DemoStore(join(root, 'engine.sqlite'));
});
afterEach(() => {
  store.close();
  rmSync(root, { recursive: true, force: true });
});
function hold(listingId = 'nest-bandra') {
  return store.mutate(driver, 'hold', { listingId, start }, now) as Booking;
}
function pay(booking: Booking, kind = 'deposit', at = now, idempotencyKey = randomUUID()) {
  return store.mutate(
    driver,
    'pay',
    { bookingId: booking.id, kind, outcome: 'success', idempotencyKey },
    at,
  ) as {
    booking: Booking;
    payment: Payment;
    duplicate: boolean;
  };
}
function complete(booking: Booking) {
  pay(booking);
  pay(booking, 'balance');
  store.mutate(
    host,
    'check_in',
    { bookingId: booking.id, code: booking.checkInCode, simulateArrival: true },
    now,
  );
  store.mutate(host, 'start_session', { bookingId: booking.id }, now);
  return store.mutate(host, 'complete', { bookingId: booking.id }, now) as Booking;
}

describe('Audit booking race and time regressions', () => {
  it.each(['disable', 'pause', 'edit'])(
    'releases unpaid checkout on %s and rejects a later deposit',
    (change) => {
      const booking = hold();
      if (change === 'disable')
        store.mutate(admin, 'moderate', { id: booking.listingId, status: 'disabled' }, now);
      if (change === 'pause') store.mutate(host, 'toggle_listing', { id: booking.listingId }, now);
      if (change === 'edit') {
        const listing = store.rows<Listing>('listings').find((l) => l.id === booking.listingId)!;
        store.mutate(host, 'edit_listing', { ...listing, authorized: true }, now);
      }
      expect(store.snapshot(driver, now).bookings[0].status).toBe('cancelled');
      expect(store.publicAvailability(booking.listingId, now)).toHaveLength(0);
      expect(() => pay(booking)).toThrow('expired');
      expect(store.snapshot(driver, now).payments).toHaveLength(0);
      expect(store.snapshot(driver, now).ledger).toHaveLength(0);
    },
  );

  it('refunds a paused manual request once and makes duplicate callbacks read-only', () => {
    const booking = hold('nest-pune');
    const key = randomUUID();
    expect(pay(booking, 'deposit', now, key).booking.status).toBe('pending_approval');
    store.mutate(host, 'toggle_listing', { id: booking.listingId }, now);
    store.mutate(admin, 'moderate', { id: booking.listingId, status: 'disabled' }, now);
    const replay = pay(booking, 'deposit', now, key);
    expect(replay.duplicate).toBe(true);
    expect(replay.booking).toMatchObject({ status: 'cancelled', paymentStatus: 'refunded' });
    expect(() => store.mutate(host, 'accept', { bookingId: booking.id }, now)).toThrow('pending');
    expect(() => store.mutate(host, 'reject', { bookingId: booking.id }, now)).toThrow('cannot');
    const ledger = store.snapshot(driver, now).ledger;
    expect(ledger.filter((row) => row.kind === 'refund')).toHaveLength(1);
    expect(ledger.reduce((sum, row) => sum + row.amount, 0)).toBe(0);
    expect(store.db.prepare('select count(*) as count from refunds').get()).toEqual({ count: 1 });
  });

  it('independently rechecks eligibility for deposit and manual acceptance', () => {
    const booking = hold();
    const listing = store.rows<Listing>('listings').find((l) => l.id === booking.listingId)!;
    // Simulate an imported/older file state, bypassing the new automatic cancellation path.
    store.put('listings', { ...listing, status: 'disabled' });
    expect(() => pay(booking)).toThrow('no longer bookable');
    expect(store.snapshot(driver, now).payments).toHaveLength(0);
    const pending = hold('nest-pune');
    pay(pending);
    const manual = store.rows<Listing>('listings').find((l) => l.id === pending.listingId)!;
    store.put('listings', { ...manual, available: false });
    expect(() => store.mutate(host, 'accept', { bookingId: pending.id }, now)).toThrow(
      'no longer bookable',
    );
    expect(
      (store.mutate(host, 'reject', { bookingId: pending.id }, now) as Booking).paymentStatus,
    ).toBe('refunded');
  });

  it('refunds the whole paid amount on late cancellation when the charger becomes unavailable', () => {
    const booking = hold();
    pay(booking);
    pay(booking, 'balance');
    store.mutate(host, 'toggle_listing', { id: booking.listingId }, now);
    expect(store.snapshot(driver, now).bookings[0].status).toBe('confirmed');
    expect(
      (store.mutate(driver, 'cancel', { bookingId: booking.id }, Date.parse(start)) as Booking)
        .paymentStatus,
    ).toBe('refunded');
    expect(store.snapshot(driver, now).ledger.find((row) => row.kind === 'refund')?.amount).toBe(
      -booking.total,
    );
  });

  it.each([0, 86400000])(
    'rejects a new balance payment at/after slot end (+%d ms) without ledger changes',
    (delay) => {
      const booking = hold();
      pay(booking);
      expect(() => pay(booking, 'balance', Date.parse(booking.end) + delay)).toThrow(
        'reserved time has ended',
      );
      const snapshot = store.snapshot(driver, now);
      expect(snapshot.payments).toHaveLength(1);
      expect(snapshot.ledger.map((row) => row.kind)).toEqual(['deposit']);
      expect(snapshot.bookings[0].paymentStatus).toBe('deposit_paid');
    },
  );

  it('accepts balance before the deadline and preserves replay after the deadline', () => {
    const booking = hold();
    pay(booking);
    const key = randomUUID();
    expect(pay(booking, 'balance', Date.parse(booking.end) - 1, key).booking.paymentStatus).toBe(
      'paid',
    );
    expect(pay(booking, 'balance', Date.parse(booking.end) + 86400000, key).duplicate).toBe(true);
    expect(store.snapshot(driver, now).ledger.filter((row) => row.kind === 'balance')).toHaveLength(
      1,
    );
  });

  it('will not accept an elapsed manual request and retains its full-refund rejection path', () => {
    const booking = hold('nest-pune');
    pay(booking);
    expect(() =>
      store.mutate(host, 'accept', { bookingId: booking.id }, Date.parse(booking.end)),
    ).toThrow('reserved time has ended');
    expect(
      (store.mutate(host, 'reject', { bookingId: booking.id }, Date.parse(booking.end)) as Booking)
        .paymentStatus,
    ).toBe('refunded');
  });

  it('records a completed dispute after slot reuse without blocking the replacement or duplicating earnings', () => {
    const booking = hold();
    complete(booking);
    const replacement = hold();
    const disputed = store.mutate(driver, 'dispute', { bookingId: booking.id }, now) as Booking;
    expect(disputed).toMatchObject({ status: 'disputed', sessionStatus: 'completed' });
    expect(slotAvailable(booking, [disputed], now)).toBe(true);
    expect(store.publicAvailability(booking.listingId, now)).toHaveLength(1);
    expect(pay(replacement).booking.status).toBe('confirmed');
    const earnings = store.snapshot(host, now).ledger.filter((row) => row.kind === 'host_earning');
    expect(earnings).toHaveLength(1);
    expect(earnings[0].amount).toBe(booking.total - booking.commission);
    expect(() => store.mutate(host, 'complete', { bookingId: booking.id }, now)).toThrow('active');
  });

  it('keeps an active dispute blocking the slot in both service validation and database triggers', () => {
    const booking = hold();
    pay(booking);
    const disputed = store.mutate(driver, 'dispute', { bookingId: booking.id }, now) as Booking;
    expect(slotAvailable(booking, [disputed], now)).toBe(false);
    expect(store.publicAvailability(booking.listingId, now)).toHaveLength(1);
    expect(() => hold()).toThrow('reserved');
    expect(() => store.put('bookings', { ...booking, id: randomUUID() })).toThrow('reserved');
  });

  it('upgrades existing overlap triggers without changing historical booking or ledger data', () => {
    const booking = hold();
    complete(booking);
    const ledger = store.snapshot(driver, now).ledger;
    store.db.exec(`DROP TRIGGER no_overlap_update;
      CREATE TRIGGER no_overlap_update BEFORE UPDATE ON bookings
      WHEN json_extract(NEW.data,'$.status')='disputed'
      BEGIN SELECT RAISE(ABORT,'legacy dispute trigger'); END;
      PRAGMA user_version=0;`);
    store.close();
    store = new DemoStore(join(root, 'engine.sqlite'));
    expect(store.snapshot(driver, now).ledger).toEqual(ledger);
    const replacement = hold();
    expect(
      (store.mutate(driver, 'dispute', { bookingId: booking.id }, now) as Booking).status,
    ).toBe('disputed');
    expect(() => store.put('bookings', { ...replacement, id: randomUUID() })).toThrow('reserved');
  });

  it('uses the snapshotted nondefault grace in both enforcement and the error', () => {
    const booking = hold();
    pay(booking);
    const confirmed = store.snapshot(driver, now).bookings[0];
    store.put('bookings', { ...confirmed, graceMinutes: 30 });
    expect(() =>
      store.mutate(host, 'no_show', { bookingId: booking.id }, Date.parse(start) + 29 * 60000),
    ).toThrow('30-minute grace');
    expect(
      (
        store.mutate(
          host,
          'no_show',
          { bookingId: booking.id },
          Date.parse(start) + 30 * 60000,
        ) as Booking
      ).status,
    ).toBe('no_show');
  });
});
