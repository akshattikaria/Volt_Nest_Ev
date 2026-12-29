import { describe, it, expect } from 'vitest';
import {
  filterListings,
  pricing,
  slotsFor,
  validateSlot,
  waitlistSchema,
  listingSchema,
  historyLabel,
  money,
} from '../src/lib/domain';
import { demoListings } from '../src/lib/fixtures';
describe('Activity trail wording', () => {
  it('describes stored state transitions in plain language', () => {
    expect(historyLabel('check_in: confirmed / checked_in')).toBe(
      'Driver checked in with the booking code',
    );
    expect(historyLabel('complete: completed / completed')).toBe('Charging session completed');
    expect(historyLabel('Simulated refund: 6000 paise')).toBe('Simulated refund of ₹60');
  });
  it('leaves readable and unknown events unchanged', () => {
    for (const event of ['Unpaid slot hold expired', 'constructor: held / not_started'])
      expect(historyLabel(event)).toBe(event);
  });
});
describe('Discovery and technical compatibility', () => {
  it('searches neighbourhoods without case sensitivity', () =>
    expect(filterListings(demoListings, { q: 'BANDRA' }).map((l) => l.id)).toEqual([
      'nest-bandra',
    ]));
  it('filters city, connector, vehicle, speed and paise price', () => {
    expect(
      filterListings(demoListings, {
        city: 'Mumbai',
        connector: 'CCS2',
        vehicle: 'car',
        speed: 'fast',
        maxPrice: 50000,
      }),
    ).toHaveLength(1);
    expect(
      filterListings(demoListings, { vehicle: 'two-wheeler' }).every(
        (l) => l.connector === 'LECCS',
      ),
    ).toBe(true);
    expect(filterListings(demoListings, { maxPrice: 10000 })).toHaveLength(1);
  });
  it('never includes an unapproved listing', () =>
    expect(filterListings(demoListings, {}).some((l) => l.status !== 'approved')).toBe(false));
  it('filters temporary unavailability', () =>
    expect(
      filterListings([{ ...demoListings[0], available: false }], { available: true }),
    ).toHaveLength(0));
  it('rejects unsafe connector declarations', () => {
    const base = { ...demoListings[0], authorized: true };
    expect(listingSchema.safeParse({ ...base, current: 'DC' }).success).toBe(false);
    expect(
      listingSchema.safeParse({ ...base, connector: 'LECCS', current: 'DC', vehicles: ['car'] })
        .success,
    ).toBe(false);
  });
});
describe('Integer accounting', () => {
  it('includes the 30% deposit in the ₹200 total', () =>
    expect(pricing(20000)).toEqual({
      total: 20000,
      deposit: 6000,
      balance: 14000,
      commission: 0,
      host: 20000,
    }));
  it('supports a 50% deposit', () => expect(pricing(20000, 50).balance).toBe(10000));
  it('rounds paise once and conserves total', () => {
    const p = pricing(10001, 30, 12);
    expect(p.deposit + p.balance).toBe(p.total);
    expect(p.host + p.commission).toBe(p.total);
    expect(p.deposit).toBe(3000);
  });
  it('rejects invalid price configuration', () => {
    expect(() => pricing(-2)).toThrow();
    expect(() => pricing(100, 101)).toThrow();
    for (const value of [NaN, Infinity, -Infinity, 1.5]) {
      expect(() => pricing(100, value)).toThrow('Invalid pricing');
      expect(() => pricing(100, 30, value)).toThrow('Invalid pricing');
    }
    expect(() => pricing(Number.MAX_SAFE_INTEGER + 1)).toThrow('Invalid pricing');
  });
  it('formats Indian rupees', () => expect(money(20000)).toBe('₹200'));
});
describe('Slot validation in Asia/Kolkata', () => {
  const l = demoListings[0];
  it('converts the local opening time to UTC', () => {
    const slots = slotsFor(l, '2030-01-02');
    expect(slots[0].start).toBe('2030-01-02T00:30:00.000Z');
    expect(slots).toHaveLength(9);
    expect(slots.at(-1)?.end).toBe('2030-01-02T18:30:00.000Z');
  });
  it('rejects past, off-grid and far-future reservations', () => {
    expect(() => validateSlot(l, '2020-01-02T00:30:00Z')).toThrow('future');
    expect(() => validateSlot(l, '2030-01-02T00:40:00Z', Date.parse('2030-01-01'))).toThrow(
      'schedule',
    );
    expect(() => validateSlot(l, '2031-01-02T00:30:00Z', Date.parse('2030-01-01'))).toThrow(
      '90 days',
    );
  });
  it('does not create slots from malformed calendar input', () =>
    expect(slotsFor(l, 'wrong')).toEqual([]));
  it('rejects impossible dates rather than normalizing them into another month', () => {
    for (const date of ['2030-02-29', '2030-02-31', '2030-04-31', '2030-13-01'])
      expect(slotsFor(l, date)).toEqual([]);
    expect(slotsFor(l, '2032-02-29')).toHaveLength(9);
  });
  it('rejects malformed internal schedules instead of looping or inventing slots', () => {
    for (const duration of [0, -30, NaN, Infinity, 31, 270])
      expect(slotsFor({ ...l, duration }, '2030-01-02')).toEqual([]);
    for (const schedule of [
      { opens: -1, closes: 24 },
      { opens: 6, closes: 25 },
      { opens: 6.5, closes: 24 },
      { opens: 7, closes: 7 },
    ])
      expect(slotsFor({ ...l, ...schedule }, '2030-01-02')).toEqual([]);
  });
});
describe('Waitlist validation', () => {
  const valid = {
    email: 'hello@example.com',
    city: 'Pune',
    interest: 'both',
    vehicle: 'car',
    consent: true,
    website: '',
  };
  it('requires consent and rejects honeypot bots', () => {
    expect(waitlistSchema.safeParse({ ...valid, consent: false }).success).toBe(false);
    expect(waitlistSchema.safeParse({ ...valid, website: 'spam' }).success).toBe(false);
  });
  it('validates email, city, interest and vehicle', () => {
    expect(waitlistSchema.safeParse({ ...valid, email: 'x' }).success).toBe(false);
    expect(waitlistSchema.safeParse({ ...valid, city: '' }).success).toBe(false);
    expect(waitlistSchema.safeParse({ ...valid, vehicle: 'none' }).success).toBe(false);
    expect(waitlistSchema.safeParse({ ...valid, interest: 'host', vehicle: 'none' }).success).toBe(
      true,
    );
  });
  it('normalizes email case', () =>
    expect(waitlistSchema.parse({ ...valid, email: 'HELLO@EXAMPLE.COM' }).email).toBe(
      'hello@example.com',
    ));
});
