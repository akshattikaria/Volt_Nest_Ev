import { z } from 'zod';
import type { PrelaunchDashboard } from './prelaunch';
export const BRAND = { name: 'VoltNest', tagline: 'Good energy. Shared.' };
function percentage(value: string | undefined, fallback: number, min = 1) {
  const n = value === undefined || value === '' ? fallback : Number(value);
  if (!Number.isInteger(n) || n < min || n > 100)
    throw new Error('Invalid marketplace percentage configuration');
  return n;
}
function bounded(value: string | undefined, fallback: number, max: number) {
  const n = value === undefined || value === '' ? fallback : Number(value);
  if (!Number.isInteger(n) || n < 0 || n > max)
    throw new Error('Invalid booking policy configuration');
  return n;
}
export const POLICY = {
  depositPercent: percentage(process.env.NEXT_PUBLIC_DEPOSIT_PERCENT, 30),
  commissionPercent: percentage(process.env.NEXT_PUBLIC_COMMISSION_PERCENT, 0, 0),
  holdMinutes: bounded(process.env.NEXT_PUBLIC_HOLD_MINUTES, 10, 30) || 1,
  freeCancellationHours: bounded(process.env.NEXT_PUBLIC_FREE_CANCELLATION_HOURS, 2, 168),
  graceMinutes: bounded(process.env.NEXT_PUBLIC_GRACE_MINUTES, 15, 120),
  retainLateDeposit: process.env.NEXT_PUBLIC_RETAIN_LATE_DEPOSIT !== 'false',
};
export type Role = 'driver' | 'host' | 'admin';
export type User = { id: string; name: string; email: string; role: Role };
export type Listing = {
  id: string;
  hostId: string;
  name: string;
  city: string;
  area: string;
  lat: number;
  lng: number;
  connector: 'Type 2' | 'CCS2' | 'LECCS';
  power: number;
  current: 'AC' | 'DC';
  vehicles: ('car' | 'two-wheeler')[];
  price: number;
  duration: number;
  opens: number;
  closes: number;
  description: string;
  access: string;
  amenities: string[];
  image: string;
  photos?: string[];
  photoKeys?: string[];
  schedules?: { day: number; opens: number; closes: number }[];
  status: 'pending' | 'approved' | 'rejected' | 'disabled';
  available: boolean;
  manualApproval: boolean;
  residential: boolean;
  hostName: string;
  createdAt: string;
};
export type BookingStatus =
  | 'held'
  | 'pending_approval'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'expired'
  | 'rejected'
  | 'no_show'
  | 'disputed';
export type PaymentStatus = 'unpaid' | 'deposit_paid' | 'paid' | 'refunded';
export type SessionStatus = 'not_started' | 'checked_in' | 'charging' | 'completed';
export type Booking = {
  id: string;
  reference: string;
  driverId: string;
  listingId: string;
  start: string;
  end: string;
  status: BookingStatus;
  paymentStatus: PaymentStatus;
  sessionStatus: SessionStatus;
  total: number;
  deposit: number;
  commission: number;
  depositPercent: number;
  commissionPercent: number;
  freeCancellationHours: number;
  graceMinutes: number;
  retainLateDeposit: boolean;
  holdUntil: string;
  checkInCode: string;
  createdAt: string;
};
export type Payment = {
  id: string;
  bookingId: string;
  kind: 'deposit' | 'balance';
  amount: number;
  status: 'succeeded' | 'failed' | 'cancelled';
  idempotencyKey: string;
  createdAt: string;
};
export type Ledger = {
  id: string;
  bookingId: string;
  kind: 'deposit' | 'balance' | 'refund' | 'host_earning' | 'commission';
  amount: number;
  createdAt: string;
};
export type History = {
  id: string;
  bookingId: string;
  actorId: string;
  event: string;
  createdAt: string;
};
export type Waitlist = {
  id: string;
  email: string;
  city: string;
  interest: string;
  vehicle: string;
  createdAt: string;
};
export type Snapshot = {
  listings: Listing[];
  bookings: Booking[];
  payments: Payment[];
  ledger: Ledger[];
  history: History[];
  waitlist: Waitlist[];
  user: User | null;
  mode: 'demo' | 'supabase' | 'preview';
  prelaunch?: PrelaunchDashboard;
  stats?: { users: number; hosts: number } | null;
  demoAdminEnabled?: boolean;
};
export class DomainError extends Error {
  constructor(
    message: string,
    public status = 400,
  ) {
    super(message);
  }
}
const historyLabels: Record<string, string> = {
  accept: 'Host accepted the request',
  reject: 'Host rejected the request',
  cancel: 'Driver cancelled the reservation',
  host_failure: 'Host reported a charger failure',
  check_in: 'Driver checked in with the booking code',
  start_session: 'Charging session started',
  complete: 'Charging session completed',
  no_show: 'Driver marked as a no-show',
  dispute: 'Driver reported an issue',
};
/** Stored events keep their raw audit text; only the displayed wording changes. */
export function historyLabel(event: string) {
  const action = /^(\w+): \w+ \/ \w+$/.exec(event)?.[1];
  if (action && Object.hasOwn(historyLabels, action)) return historyLabels[action];
  const refund = /^Simulated refund: (\d+) paise$/.exec(event)?.[1];
  return refund ? `Simulated refund of ${money(Number(refund))}` : event;
}
export function money(paise: number) {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: paise % 100 ? 2 : 0,
  }).format(paise / 100);
}
export function pricing(
  total: number,
  depositPercent = POLICY.depositPercent,
  commissionPercent = POLICY.commissionPercent,
) {
  if (
    !Number.isSafeInteger(total) ||
    total <= 0 ||
    !Number.isInteger(depositPercent) ||
    depositPercent < 1 ||
    depositPercent > 100 ||
    !Number.isInteger(commissionPercent) ||
    commissionPercent < 0 ||
    commissionPercent > 100
  )
    throw new DomainError('Invalid pricing configuration');
  const deposit = Math.round((total * depositPercent) / 100),
    commission = Math.round((total * commissionPercent) / 100);
  return { total, deposit, balance: total - deposit, commission, host: total - commission };
}
export function dateLabel(value: string) {
  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(value));
}
export function indiaDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}
export function slotsFor(listing: Listing, date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return [];
  const calendar = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(+calendar) || calendar.toISOString().slice(0, 10) !== date) return [];
  // Invalid internal input must not create an unbounded loop or fabricated slots.
  if (
    !Number.isInteger(listing.duration) ||
    listing.duration < 30 ||
    listing.duration > 240 ||
    listing.duration % 30 !== 0 ||
    !Number.isInteger(listing.opens) ||
    !Number.isInteger(listing.closes) ||
    listing.opens < 0 ||
    listing.closes > 24 ||
    listing.opens >= listing.closes
  )
    return [];
  const result: { start: string; end: string }[] = [];
  for (
    let min = listing.opens * 60;
    min + listing.duration <= listing.closes * 60;
    min += listing.duration
  ) {
    const start = new Date(
      `${date}T${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}:00+05:30`,
    );
    if (!Number.isFinite(start.getTime())) return [];
    result.push({
      start: start.toISOString(),
      end: new Date(+start + listing.duration * 60000).toISOString(),
    });
  }
  return result;
}
export const activeStatuses: BookingStatus[] = [
  'held',
  'pending_approval',
  'confirmed',
  'disputed',
];
/** A dispute about a completed session is history, not a renewed reservation. */
export function occupiesSlot(booking: Pick<Booking, 'status' | 'sessionStatus'>) {
  return (
    activeStatuses.includes(booking.status) &&
    !(booking.status === 'disputed' && booking.sessionStatus === 'completed')
  );
}
export function overlaps(a: { start: string; end: string }, b: { start: string; end: string }) {
  return Date.parse(a.start) < Date.parse(b.end) && Date.parse(a.end) > Date.parse(b.start);
}
export function slotAvailable(
  slot: { start: string; end: string },
  bookings: Booking[],
  now = Date.now(),
) {
  return (
    Date.parse(slot.start) > now &&
    !bookings.some(
      (b) =>
        occupiesSlot(b) &&
        (b.status !== 'held' || Date.parse(b.holdUntil) > now) &&
        overlaps(slot, b),
    )
  );
}
export function validateSlot(listing: Listing, start: string, now = Date.now()) {
  const timestamp = Date.parse(start);
  if (!Number.isFinite(timestamp) || timestamp <= now)
    throw new DomainError('Choose a future time slot');
  if (timestamp > now + 90 * 86400000) throw new DomainError('Book up to 90 days ahead');
  const date = indiaDate(new Date(start));
  const slot = slotsFor(listing, date).find((s) => s.start === new Date(start).toISOString());
  if (!slot) throw new DomainError('This time is outside the charger schedule');
  return slot;
}
export type Filters = {
  city?: string;
  q?: string;
  connector?: string;
  vehicle?: string;
  speed?: string;
  maxPrice?: number;
  available?: boolean;
};
export function filterListings(listings: Listing[], f: Filters) {
  return listings.filter(
    (l) =>
      l.status === 'approved' &&
      (!f.city || f.city === 'All cities' || l.city === f.city) &&
      (!f.q || `${l.name} ${l.area} ${l.city}`.toLowerCase().includes(f.q.toLowerCase())) &&
      (!f.connector || l.connector === f.connector) &&
      (!f.vehicle || l.vehicles.includes(f.vehicle as 'car' | 'two-wheeler')) &&
      (!f.speed || (f.speed === 'fast' ? l.power >= 25 : l.power < 25)) &&
      (!f.maxPrice || l.price <= f.maxPrice) &&
      (!f.available || l.available),
  );
}
export const waitlistSchema = z
  .object({
    email: z
      .email()
      .max(254)
      .transform((v) => v.toLowerCase().trim()),
    city: z.string().trim().min(2).max(80),
    interest: z.enum(['driver', 'host', 'both']),
    vehicle: z.enum(['car', 'two-wheeler', 'both', 'none']),
    consent: z.literal(true),
    website: z.string().max(0),
  })
  .superRefine((v, ctx) => {
    if (v.interest !== 'host' && v.vehicle === 'none')
      ctx.addIssue({ code: 'custom', message: 'Choose a vehicle category', path: ['vehicle'] });
  });
export const listingSchema = z
  .object({
    name: z.string().trim().min(4).max(100),
    city: z.enum(['Mumbai', 'Pune', 'Bengaluru', 'Delhi']),
    area: z.string().trim().min(3).max(100),
    lat: z.number().min(6).max(38),
    lng: z.number().min(68).max(98),
    connector: z.enum(['Type 2', 'CCS2', 'LECCS']),
    power: z.number().positive().max(350),
    current: z.enum(['AC', 'DC']),
    vehicles: z.array(z.enum(['car', 'two-wheeler'])).min(1),
    price: z.number().int().min(100).max(1000000),
    duration: z
      .number()
      .int()
      .min(30)
      .max(240)
      .refine((v) => v % 30 === 0, 'Use 30-minute increments'),
    opens: z.number().int().min(0).max(23),
    closes: z.number().int().min(1).max(24),
    description: z.string().trim().min(20).max(2000),
    access: z.string().trim().min(10).max(1000),
    amenities: z.array(z.string().max(40)).max(10),
    image: z
      .string()
      .max(1000)
      .refine(
        (v) => v.startsWith('/images/') || v.startsWith('https://'),
        'Use an HTTPS photo URL or uploaded photo',
      ),
    manualApproval: z.boolean(),
    residential: z.boolean(),
    authorized: z.literal(true),
  })
  .superRefine((v, ctx) => {
    if (v.closes <= v.opens || (v.closes - v.opens) * 60 < v.duration)
      ctx.addIssue({ code: 'custom', message: 'Operating hours must fit at least one slot' });
    if (
      (v.connector === 'Type 2' && v.current !== 'AC') ||
      (v.connector !== 'Type 2' && v.current !== 'DC')
    )
      ctx.addIssue({
        code: 'custom',
        message: 'Type 2 uses AC; CCS2 and LECCS use DC in this prototype',
      });
    if (v.connector === 'LECCS' && v.vehicles.includes('car'))
      ctx.addIssue({
        code: 'custom',
        message: 'LECCS is restricted to compatible two-wheelers in this prototype',
      });
  });
export function refundAmount(booking: Booking, now: number, hostFailure = false) {
  const paid =
    booking.paymentStatus === 'paid'
      ? booking.total
      : booking.paymentStatus === 'deposit_paid'
        ? booking.deposit
        : 0;
  return hostFailure ||
    Date.parse(booking.start) - now >=
      (booking.freeCancellationHours ?? POLICY.freeCancellationHours) * 3600000 ||
    !(booking.retainLateDeposit ?? POLICY.retainLateDeposit)
    ? paid
    : Math.max(0, paid - booking.deposit);
}
