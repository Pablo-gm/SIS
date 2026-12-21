import { describe, expect, it } from 'vitest';
import { canManage, manageableRoles, ROLES, type Role } from './roles';

const expected: Record<Role, Role[]> = {
  SUPER_ADMIN: ['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'PARENT', 'STUDENT'],
  ADMIN: ['TEACHER', 'PARENT', 'STUDENT'],
  TEACHER: [],
  PARENT: [],
  STUDENT: [],
};

describe('canManage', () => {
  for (const actor of ROLES) {
    for (const target of ROLES) {
      const allowed = expected[actor].includes(target);
      it(`${actor} ${allowed ? 'can' : 'cannot'} manage ${target}`, () => {
        expect(canManage(actor, target)).toBe(allowed);
      });
    }
  }

  it('manageableRoles matches the matrix', () => {
    for (const actor of ROLES) expect(manageableRoles(actor)).toEqual(expected[actor]);
  });
});
