import { BadRequestException } from '@nestjs/common';
import type { StudentRef } from '@sis/shared';
import type { Prisma } from '../generated/prisma/client';

export const personSelect = { id: true, firstName: true, lastName: true } as const;
export const studentSelect = {
  ...personSelect,
  status: true,
  studentProfile: { select: { studentNumber: true } },
} as const;
export const byName = [
  { lastName: 'asc' },
  { firstName: 'asc' },
  { id: 'asc' },
] satisfies Prisma.UserOrderByWithRelationInput[];

type StudentRecord = Prisma.UserGetPayload<{ select: typeof studentSelect }>;

/** Name and student number only, which is all that teachers may see. */
export function toStudentRef(u: StudentRecord): StudentRef {
  return {
    id: u.id,
    firstName: u.firstName,
    lastName: u.lastName,
    studentNumber: u.studentProfile?.studentNumber ?? '',
  };
}

/** Throws unless every id is an active user with the role. */
export async function assertActive(
  tx: Prisma.TransactionClient,
  role: 'TEACHER' | 'STUDENT',
  userIds: string[],
): Promise<void> {
  const count = await tx.user.count({ where: { id: { in: userIds }, role, status: 'ACTIVE' } });
  if (count !== new Set(userIds).size) {
    throw new BadRequestException(`Only active ${role.toLowerCase()}s can be added`);
  }
}
