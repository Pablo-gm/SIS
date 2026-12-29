export const ROLES = ['SUPER_ADMIN', 'ADMIN', 'TEACHER', 'PARENT', 'STUDENT'] as const;
export type Role = (typeof ROLES)[number];

export const USER_STATUSES = ['ACTIVE', 'DISABLED'] as const;
export type UserStatus = (typeof USER_STATUSES)[number];

export const RELATIONSHIPS = ['MOTHER', 'FATHER', 'GUARDIAN', 'OTHER'] as const;
export type Relationship = (typeof RELATIONSHIPS)[number];

export const ROLE_LABELS: Record<Role, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  TEACHER: 'Teacher',
  PARENT: 'Parent',
  STUDENT: 'Student',
};

/** Which roles each role is allowed to create, edit, disable and reset. */
const MANAGEABLE_ROLES: Record<Role, readonly Role[]> = {
  SUPER_ADMIN: ROLES,
  ADMIN: ['TEACHER', 'PARENT', 'STUDENT'],
  TEACHER: [],
  PARENT: [],
  STUDENT: [],
};

export function canManage(actorRole: Role, targetRole: Role): boolean {
  return MANAGEABLE_ROLES[actorRole].includes(targetRole);
}

export function manageableRoles(actorRole: Role): Role[] {
  return [...MANAGEABLE_ROLES[actorRole]];
}

/** Roles that may access user management at all. */
export const USER_ADMIN_ROLES: readonly Role[] = ['SUPER_ADMIN', 'ADMIN'];

/** Roles that may change school years, subjects, groups and classes. */
export const ACADEMIC_ADMIN_ROLES: readonly Role[] = ['SUPER_ADMIN', 'ADMIN'];

/** Roles that have classes of their own to look at. */
export const MY_CLASSES_ROLES: readonly Role[] = ['TEACHER', 'PARENT', 'STUDENT'];
