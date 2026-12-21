import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { ROLES } from '@sis/shared';
import { assertCanChangeStatus, assertCanManage, type StatusChange } from './user-policy';

describe('assertCanManage', () => {
  it('lets admins manage teachers, parents and students only', () => {
    for (const role of ['TEACHER', 'PARENT', 'STUDENT'] as const) {
      expect(() => assertCanManage('ADMIN', role)).not.toThrow();
    }
    for (const role of ['ADMIN', 'SUPER_ADMIN'] as const) {
      expect(() => assertCanManage('ADMIN', role)).toThrow(ForbiddenException);
    }
  });

  it('blocks non-admin roles from managing anyone', () => {
    for (const actor of ['TEACHER', 'PARENT', 'STUDENT'] as const) {
      for (const target of ROLES) expect(() => assertCanManage(actor, target)).toThrow();
    }
  });
});

describe('assertCanChangeStatus', () => {
  const base: StatusChange = {
    actor: { id: 'a', role: 'SUPER_ADMIN' },
    target: { id: 'b', role: 'SUPER_ADMIN', status: 'ACTIVE' },
    newStatus: 'DISABLED',
    activeSuperAdminCount: 2,
  };

  it('allows disabling another super admin when one remains', () => {
    expect(() => assertCanChangeStatus(base)).not.toThrow();
  });

  it('refuses to disable the last active super admin', () => {
    expect(() => assertCanChangeStatus({ ...base, activeSuperAdminCount: 1 })).toThrow(
      'The last active super admin cannot be disabled',
    );
  });

  it('refuses to change your own status', () => {
    expect(() => assertCanChangeStatus({ ...base, target: { ...base.target, id: 'a' } })).toThrow(
      BadRequestException,
    );
  });

  it('allows re-enabling regardless of count', () => {
    expect(() =>
      assertCanChangeStatus({
        ...base,
        target: { ...base.target, status: 'DISABLED' },
        newStatus: 'ACTIVE',
        activeSuperAdminCount: 0,
      }),
    ).not.toThrow();
  });

  it('applies the role matrix', () => {
    expect(() => assertCanChangeStatus({ ...base, actor: { id: 'a', role: 'ADMIN' } })).toThrow(
      ForbiddenException,
    );
  });
});
