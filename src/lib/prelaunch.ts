import { z } from 'zod';
import type { Listing, Waitlist } from './domain';
export type ApplicationStatus =
  'draft' | 'submitted' | 'changes_requested' | 'approved' | 'rejected';
export type ApplicationPhoto = { key: string; url?: string };
export type ApplicationSchedule = { day: number; opens: number; closes: number };
// Publication versions are stored as PostgreSQL int4 values.
const publicationVersion = z.number().int().positive().max(2147483647);
export const publicationStateSchema = z.object({
  hostPaused: z.boolean(),
  adminSuspended: z.boolean(),
  publicVisible: z.boolean(),
  moderationReason: z.string().max(1500),
  version: publicationVersion,
  updatedAt: z.iso.datetime({ offset: true }),
});
export type ListingPublication = z.infer<typeof publicationStateSchema>;
export const setPublicationSchema = z.strictObject({
  id: z.uuid(),
  paused: z.boolean(),
  expectedVersion: publicationVersion,
});
export const moderatePublicationSchema = z.strictObject({
  id: z.uuid(),
  suspended: z.boolean(),
  reason: z.string().trim().min(10).max(1500),
  expectedVersion: publicationVersion,
});
export const reviewApplicationSchema = z.strictObject({
  id: z.uuid(),
  status: z.enum(['approved', 'rejected', 'changes_requested']),
  reason: z.string().trim().min(10).max(1500),
  expectedRevision: publicationVersion,
  expectedSubmissionVersion: publicationVersion,
});
export type ApplicationDetails = Partial<
  Omit<Listing, 'id' | 'hostId' | 'status' | 'createdAt' | 'hostName' | 'photos' | 'schedules'>
> & {
  authorized?: boolean;
  photos?: ApplicationPhoto[];
  schedules?: ApplicationSchedule[];
};
export type HostApplication = {
  id: string;
  ownerId: string;
  listingId?: string | null;
  status: ApplicationStatus;
  details: ApplicationDetails;
  reviewReason: string;
  revision: number;
  submissionVersion: number;
  createdAt: string;
  updatedAt: string;
  submittedAt?: string | null;
  publication?: ListingPublication;
};
export type PrivacyRequest = {
  id: string;
  userId?: string;
  kind: 'deletion' | 'export';
  status: 'pending' | 'fulfilled' | 'rejected' | 'cancelled';
  reason?: string;
  resolution?: string;
  createdAt: string;
  resolvedAt?: string | null;
};
export type AdminQueueName = 'applications' | 'privacy' | 'waitlist';
export type AdminQueueQuery = {
  queue: AdminQueueName;
  page: number;
  pageSize: number;
  q: string;
  status: string;
};
export type QueuePagination = { page: number; pageSize: number; total: number };
export type AdminQueuePage =
  | { queue: 'applications'; items: HostApplication[]; pagination: QueuePagination }
  | { queue: 'privacy'; items: PrivacyRequest[]; pagination: QueuePagination }
  | { queue: 'waitlist'; items: Waitlist[]; pagination: QueuePagination };
export const adminQueueQuerySchema = z
  .object({
    queue: z.enum(['applications', 'privacy', 'waitlist']),
    page: z.coerce.number().int().min(1).max(10000).default(1),
    pageSize: z.coerce.number().int().min(1).max(50).default(20),
    q: z.string().trim().max(100).default(''),
    status: z.string().default(''),
  })
  .superRefine((query, context) => {
    const choices =
      query.queue === 'applications'
        ? ['', 'draft', 'submitted', 'changes_requested', 'approved', 'rejected']
        : query.queue === 'privacy'
          ? ['', 'pending', 'fulfilled', 'rejected', 'cancelled']
          : [''];
    if (!choices.includes(query.status))
      context.addIssue({
        code: 'custom',
        path: ['status'],
        message: 'Choose a valid queue status',
      });
  });
export type PrelaunchDashboard = {
  profile: {
    name: string;
    email: string;
    city: string;
    interest: 'driver' | 'host' | 'both';
    vehicle: 'car' | 'two-wheeler' | 'both' | 'none';
  } | null;
  savedIds: string[];
  savedListings?: Listing[];
  applications: HostApplication[];
  reviews: {
    id: string;
    listingId?: string;
    applicationId?: string;
    status: string;
    reason: string;
    createdAt: string;
  }[];
  privacyRequests: PrivacyRequest[];
  waitlist: Waitlist[];
  stats?: { users: number; hosts: number; waitlist: number } | null;
  pagination: { page: number; pageSize: number; total: number };
};
export type PrelaunchSnapshot = PrelaunchDashboard;
export const prelaunchActions = new Set([
  'save_application',
  'submit_application',
  'review_application',
  'update_profile',
  'toggle_saved',
  'privacy_request',
  'withdraw_waitlist',
  'review_privacy_request',
  'set_publication',
  'moderate_publication',
  'clear_unavailable_saved',
]);
export const profileSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    city: z.string().trim().min(2).max(80),
    interest: z.enum(['driver', 'host', 'both']),
    vehicle: z.enum(['car', 'two-wheeler', 'both', 'none']),
  })
  .superRefine((v, c) => {
    if (v.interest !== 'host' && v.vehicle === 'none')
      c.addIssue({ code: 'custom', path: ['vehicle'], message: 'Choose a vehicle category' });
  });
export const safeDestination = (value: string | null | undefined, fallback = '/dashboard') => {
  if (!value || !value.startsWith('/') || value.startsWith('//') || /[\\\r\n]/.test(value))
    return fallback;
  try {
    const u = new URL(value, 'https://voltnest.invalid');
    return u.origin === 'https://voltnest.invalid' ? u.pathname + u.search : fallback;
  } catch {
    return fallback;
  }
};
