import { ROLE_LABELS, type Role, type UserStatus } from '@sis/shared';

export const roleLabel = (role: Role) => ROLE_LABELS[role];
export const roleColor = (role: Role) =>
  role === 'SUPER_ADMIN' || role === 'ADMIN' ? ('indigo' as const) : ('gray' as const);
export const statusColor = (status: UserStatus) =>
  (status === 'ACTIVE' ? 'green' : 'gray') as 'green' | 'gray';
export const fullName = (u: { firstName: string; lastName: string }) =>
  `${u.firstName} ${u.lastName}`;
