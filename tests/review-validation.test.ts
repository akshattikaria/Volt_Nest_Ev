import { describe, expect, it } from 'vitest';
import { reviewApplicationSchema } from '../src/lib/prelaunch';

const valid = {
  id: '60000000-0000-4000-a000-000000000001',
  status: 'approved',
  reason: 'Reviewed the currently displayed submission.',
  expectedRevision: 2,
  expectedSubmissionVersion: 3,
};
describe('application review request contract', () => {
  it('requires both displayed identities and does not coerce or default them', () => {
    for (const key of ['expectedRevision', 'expectedSubmissionVersion'] as const) {
      const missing: Record<string, unknown> = { ...valid };
      delete missing[key];
      expect(reviewApplicationSchema.safeParse(missing).success).toBe(false);
      for (const value of [null, '2', 0, -1, 1.5, NaN, Infinity, 2147483648])
        expect(reviewApplicationSchema.safeParse({ ...valid, [key]: value }).success).toBe(false);
    }
  });
  it('retains a distinct submission identity even when the content revision is unchanged', () => {
    expect(reviewApplicationSchema.parse(valid)).toEqual(valid);
    expect(reviewApplicationSchema.parse({ ...valid, expectedSubmissionVersion: 4 })).toMatchObject(
      { expectedRevision: 2, expectedSubmissionVersion: 4 },
    );
  });
  it('bounds valid versions to positive PostgreSQL int4 values', () => {
    expect(
      reviewApplicationSchema.safeParse({
        ...valid,
        expectedRevision: 2147483647,
        expectedSubmissionVersion: 2147483647,
      }).success,
    ).toBe(true);
  });
  it('accepts only review decisions and rejects caller override fields', () => {
    for (const status of ['approved', 'changes_requested', 'rejected'])
      expect(reviewApplicationSchema.safeParse({ ...valid, status }).success).toBe(true);
    expect(reviewApplicationSchema.safeParse({ ...valid, status: 'draft' }).success).toBe(false);
    expect(reviewApplicationSchema.safeParse({ ...valid, override: true }).success).toBe(false);
  });
  it('requires an actionable trimmed review reason', () => {
    expect(reviewApplicationSchema.parse({ ...valid, reason: `  ${valid.reason}  ` }).reason).toBe(
      valid.reason,
    );
    expect(reviewApplicationSchema.safeParse({ ...valid, reason: '          ' }).success).toBe(
      false,
    );
    expect(reviewApplicationSchema.safeParse({ ...valid, reason: 'a'.repeat(1501) }).success).toBe(
      false,
    );
  });
});
