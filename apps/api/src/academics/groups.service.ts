import { ConflictException, HttpStatus, Injectable, NotFoundException } from '@nestjs/common';
import {
  type AddGroupStudentsInput,
  ALREADY_IN_GROUP,
  type CreateGroupInput,
  type GroupDetail,
  type GroupInput,
  type GroupSummary,
} from '@sis/shared';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { assertActive, byName, personSelect, studentSelect, toStudentRef } from './people';

const named = { select: { id: true, name: true } } as const;
const summaryInclude = {
  level: named,
  _count: { select: { members: true } },
} satisfies Prisma.StudentGroupInclude;

@Injectable()
export class GroupsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(schoolYearId: string): Promise<GroupSummary[]> {
    const groups = await this.prisma.studentGroup.findMany({
      where: { schoolYearId },
      include: summaryInclude,
      orderBy: [{ level: { createdAt: 'asc' } }, { name: 'asc' }],
    });
    return groups.map(toGroupSummary);
  }

  async get(id: string): Promise<GroupDetail> {
    const group = await this.prisma.studentGroup.findUnique({
      where: { id },
      include: {
        ...summaryInclude,
        schoolYear: named,
        members: { select: { student: { select: studentSelect } }, orderBy: byStudentName },
      },
    });
    if (!group) throw new NotFoundException('Group not found');
    return {
      ...toGroupSummary(group),
      schoolYear: group.schoolYear,
      students: group.members.map(({ student }) => ({
        ...toStudentRef(student),
        status: student.status,
      })),
    };
  }

  async create(data: CreateGroupInput): Promise<GroupDetail> {
    const { id } = await this.prisma.studentGroup.create({ data });
    return this.get(id);
  }

  /** If the level changes, the database updates the group's classes too. */
  async update(id: string, data: GroupInput): Promise<GroupDetail> {
    await this.prisma.studentGroup.update({ where: { id }, data });
    return this.get(id);
  }

  async remove(id: string): Promise<void> {
    await this.prisma.studentGroup.delete({ where: { id } });
  }

  /** Adds all of the students or none. Those already in the group stay in it. */
  async addStudents(id: string, { userIds, move }: AddGroupStudentsInput): Promise<GroupDetail> {
    await this.prisma.$transaction(async (tx) => {
      const group = await tx.studentGroup.findUnique({ where: { id } });
      if (!group) throw new NotFoundException('Group not found');
      await assertActive(tx, 'STUDENT', userIds);

      const { schoolYearId } = group;
      const elsewhere = { schoolYearId, studentId: { in: userIds }, groupId: { not: id } };
      if (move) {
        await tx.groupMember.deleteMany({ where: elsewhere });
      } else {
        await this.assertNoGroup(tx, elsewhere);
      }
      await tx.groupMember.createMany({
        data: [...new Set(userIds)].map((studentId) => ({ studentId, schoolYearId, groupId: id })),
        skipDuplicates: true,
      });
      // Skipping duplicates also skips a student whom another request just put in another group.
      await this.assertNoGroup(tx, elsewhere);
    });
    return this.get(id);
  }

  async removeStudent(id: string, studentId: string): Promise<GroupDetail> {
    const { count } = await this.prisma.groupMember.deleteMany({
      where: { groupId: id, studentId },
    });
    if (count === 0) throw new NotFoundException('This student is not in the group');
    return this.get(id);
  }

  private async assertNoGroup(
    tx: Prisma.TransactionClient,
    elsewhere: Prisma.GroupMemberWhereInput,
  ) {
    const members = await tx.groupMember.findMany({
      where: elsewhere,
      select: { student: { select: personSelect }, group: named },
      orderBy: byStudentName,
    });
    if (members.length === 0) return;
    const who = members.map(
      ({ student, group }) => `${student.firstName} ${student.lastName} (${group.name})`,
    );
    throw new ConflictException({
      statusCode: HttpStatus.CONFLICT,
      code: ALREADY_IN_GROUP,
      message: `Already in another group this year: ${who.join(', ')}`,
    });
  }
}

const byStudentName = byName.map((student) => ({ student }));

function toGroupSummary(
  g: Prisma.StudentGroupGetPayload<{ include: typeof summaryInclude }>,
): GroupSummary {
  return {
    id: g.id,
    name: g.name,
    gradeLevel: g.gradeLevel,
    schoolYearId: g.schoolYearId,
    level: g.level,
    studentCount: g._count.members,
  };
}
