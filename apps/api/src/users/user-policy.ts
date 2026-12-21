import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { canManage, ROLE_LABELS, type Role, type UserStatus } from '@sis/shared';

export function assertCanManage(actorRole: Role, targetRole: Role): void {
  if (!canManage(actorRole, targetRole)) {
    throw new ForbiddenException(
      `You are not allowed to manage ${ROLE_LABELS[targetRole]} accounts`,
    );
  }
}

export interface StatusChange {
  actor: { id: string; role: Role };
  target: { id: string; role: Role; status: UserStatus };
  newStatus: UserStatus;
  /** Number of ACTIVE super admins, including the target if it is one. */
  activeSuperAdminCount: number;
}

export function assertCanChangeStatus(c: StatusChange): void {
  assertCanManage(c.actor.role, c.target.role);
  if (c.actor.id === c.target.id) {
    throw new BadRequestException('You cannot change the status of your own account');
  }
  const disablingActiveSuperAdmin =
    c.newStatus === 'DISABLED' && c.target.role === 'SUPER_ADMIN' && c.target.status === 'ACTIVE';
  if (disablingActiveSuperAdmin && c.activeSuperAdminCount <= 1) {
    throw new BadRequestException('The last active super admin cannot be disabled');
  }
}
