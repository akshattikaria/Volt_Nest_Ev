import { describe, expect, it } from 'vitest';
import {
  assertDemoActionAllowed,
  assertDemoRoleAllowed,
  demoAdminAllowed,
} from '../src/lib/server/demo-security';

describe('Public demo administration boundary', () => {
  it('keeps administrator tools available in private development', () => {
    expect(demoAdminAllowed({ NODE_ENV: 'development' })).toBe(true);
    expect(() => assertDemoRoleAllowed('admin', { NODE_ENV: 'test' })).not.toThrow();
  });
  it('fails closed in production even without a deployment flag', () => {
    expect(demoAdminAllowed({ NODE_ENV: 'production' })).toBe(false);
    expect(() => assertDemoRoleAllowed('admin', { NODE_ENV: 'production' })).toThrow('disabled');
  });
  it('also disables admin in a publicly exposed development preview', () => {
    expect(demoAdminAllowed({ NODE_ENV: 'development', PUBLIC_DEMO: 'true' })).toBe(false);
    expect(() => assertDemoRoleAllowed('admin', { PUBLIC_DEMO: 'true' })).toThrow();
  });
  it('does not allow the flag to re-enable admin on a production server', () => {
    expect(demoAdminAllowed({ NODE_ENV: 'production', PUBLIC_DEMO: 'false' })).toBe(false);
  });
  it('keeps driver, host and anonymous workspaces usable in the public demo', () => {
    for (const role of ['driver', 'host', 'visitor']) {
      expect(() => assertDemoRoleAllowed(role, { NODE_ENV: 'production' })).not.toThrow();
    }
  });
  it('blocks direct moderation calls while preserving ordinary booking actions', () => {
    expect(() => assertDemoActionAllowed('moderate', { NODE_ENV: 'production' })).toThrow(
      'restricted',
    );
    expect(() => assertDemoActionAllowed('moderate', { NODE_ENV: 'development' })).not.toThrow();
    for (const action of ['hold', 'pay', 'check_in', 'complete', 'waitlist']) {
      expect(() => assertDemoActionAllowed(action, { NODE_ENV: 'production' })).not.toThrow();
    }
  });
});
