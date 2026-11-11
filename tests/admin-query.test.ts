import { describe, expect, it } from 'vitest';
import { adminQueueQuerySchema } from '../src/lib/prelaunch';

describe('administration queue request validation', () => {
  it('uses bounded defaults and trims the applied search', () => {
    expect(adminQueueQuerySchema.parse({ queue: 'privacy', q: '  Pune  ' })).toEqual({
      queue: 'privacy',
      page: 1,
      pageSize: 20,
      q: 'Pune',
      status: '',
    });
  });
  it('rejects malformed and unbounded page requests', () => {
    for (const fields of [
      { page: '0' },
      { page: '1.5' },
      { page: '10001' },
      { page: 'NaN' },
      { pageSize: '0' },
      { pageSize: '51' },
      { q: 'x'.repeat(101) },
    ])
      expect(adminQueueQuerySchema.safeParse({ queue: 'applications', ...fields }).success).toBe(
        false,
      );
  });
  it('prevents applying statuses from an unrelated queue', () => {
    for (const fields of [
      { queue: 'applications', status: 'pending' },
      { queue: 'privacy', status: 'submitted' },
      { queue: 'waitlist', status: 'approved' },
      { queue: 'unknown', status: '' },
    ])
      expect(adminQueueQuerySchema.safeParse(fields).success).toBe(false);
    expect(adminQueueQuerySchema.parse({ queue: 'privacy', status: 'pending' }).status).toBe(
      'pending',
    );
    expect(adminQueueQuerySchema.parse({ queue: 'applications', status: 'submitted' }).status).toBe(
      'submitted',
    );
  });
});
