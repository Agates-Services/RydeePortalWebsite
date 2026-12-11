import { describe, expect, it } from 'vitest';
import { AREAS, canAccess, DEFERRED_ROUTES, roleAllows, type AreaId } from './permissions';

const who = (areas: AreaId[], mustChangePassword = false) => ({ areas, mustChangePassword });
const admin = who(AREAS.map((a) => a.id));
const operator = who(['live', 'rides', 'riders', 'customers', 'support']);

describe('canAccess', () => {
  it('denies everything when signed out', () => {
    expect(canAccess(null, 'dashboard')).toBe(false);
  });

  it('gives every area every route that is not deferred', () => {
    expect(canAccess(admin, 'staff')).toBe(true);
    expect(roleAllows(admin, 'payments')).toBe(true);
  });

  it('closes deferred screens while the areas still allow them', () => {
    for (const route of DEFERRED_ROUTES) {
      expect(canAccess(admin, route)).toBe(false);
      expect(roleAllows(admin, route)).toBe(true);
    }
    expect([...DEFERRED_ROUTES].sort()).toEqual([
      'chat',
      'dispatch',
      'notify',
      'payments',
      'pricing',
      'promos',
      'reports',
      'safety',
      'support',
    ]);
  });

  it('limits staff to the areas from /admin/me', () => {
    expect(canAccess(operator, 'live')).toBe(true);
    expect(canAccess(operator, 'payments')).toBe(false);
    expect(canAccess(operator, 'staff')).toBe(false);
    expect(canAccess(operator, 'dashboard')).toBe(true);
    expect(canAccess(who([]), 'profile')).toBe(true);
  });

  it('allows only the profile until a temporary password is changed', () => {
    const temp = who(admin.areas, true);
    expect(canAccess(temp, 'profile')).toBe(true);
    expect(canAccess(temp, 'dashboard')).toBe(false);
    expect(canAccess(temp, 'rides')).toBe(false);
  });
});
