import type { UserDetail, UserSummary } from '@sis/shared';
import type { Prisma } from '../generated/prisma/client';

const linkedUserSelect = { id: true, firstName: true, lastName: true, email: true } as const;

export const userDetailInclude = {
  teacherProfile: true,
  parentProfile: true,
  studentProfile: true,
  children: { include: { student: { select: linkedUserSelect } } },
  guardians: { include: { parent: { select: linkedUserSelect } } },
} satisfies Prisma.UserInclude;

type UserDetailRecord = Prisma.UserGetPayload<{ include: typeof userDetailInclude }>;
type UserSummaryRecord = Pick<
  UserDetailRecord,
  | 'id'
  | 'email'
  | 'firstName'
  | 'lastName'
  | 'role'
  | 'status'
  | 'mustChangePassword'
  | 'createdAt'
  | 'updatedAt'
>;

export function toUserSummary(u: UserSummaryRecord): UserSummary {
  return {
    id: u.id,
    email: u.email,
    firstName: u.firstName,
    lastName: u.lastName,
    role: u.role,
    status: u.status,
    mustChangePassword: u.mustChangePassword,
    createdAt: u.createdAt.toISOString(),
    updatedAt: u.updatedAt.toISOString(),
  };
}

export function toUserDetail(u: UserDetailRecord): UserDetail {
  return {
    ...toUserSummary(u),
    teacher: u.teacherProfile
      ? {
          employeeNumber: u.teacherProfile.employeeNumber,
          department: u.teacherProfile.department,
        }
      : null,
    parent: u.parentProfile ? { phone: u.parentProfile.phone } : null,
    student: u.studentProfile
      ? {
          studentNumber: u.studentProfile.studentNumber,
          dateOfBirth: u.studentProfile.dateOfBirth.toISOString().slice(0, 10),
          gradeLevel: u.studentProfile.gradeLevel,
        }
      : null,
    children: u.children.map((l) => ({ ...l.student, relationship: l.relationship })),
    guardians: u.guardians.map((l) => ({ ...l.parent, relationship: l.relationship })),
  };
}
