import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type {
  ClassDetail,
  ClassSummary,
  CreateClassInput,
  ListClassesQuery,
  UpdateClassInput,
} from '@sis/shared';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { assertActive, byName, personSelect, studentSelect, toStudentRef } from './people';

const named = { select: { id: true, name: true } } as const;

/** What a class list shows. `activeOnly` leaves out teachers whose accounts are disabled. */
export const classInclude = (activeOnly = false) =>
  ({
    subject: named,
    level: named,
    group: named,
    teachers: {
      select: { teacher: { select: personSelect } },
      where: activeOnly ? { teacher: { status: 'ACTIVE' } } : undefined,
      orderBy: byName.map((teacher) => ({ teacher })),
    },
  }) satisfies Prisma.SchoolClassInclude;

export const classOrder = [
  { level: { createdAt: 'asc' } },
  { group: { name: 'asc' } },
  { subject: { name: 'asc' } },
  { name: 'asc' },
] satisfies Prisma.SchoolClassOrderByWithRelationInput[];

/** Everyone in a class: its group's members plus the students added individually. */
export function inClass(c: { id: string; groupId: string | null }): Prisma.UserWhereInput {
  const ways: Prisma.UserWhereInput[] = [{ extraClasses: { some: { classId: c.id } } }];
  if (c.groupId) ways.push({ groups: { some: { groupId: c.groupId } } });
  return { OR: ways };
}

@Injectable()
export class ClassesService {
  constructor(private readonly prisma: PrismaService) {}

  async list({ schoolYearId, groupId, subjectId }: ListClassesQuery): Promise<ClassSummary[]> {
    const classes = await this.prisma.schoolClass.findMany({
      where: { schoolYearId, groupId, subjectId },
      include: classInclude(),
      orderBy: classOrder,
    });
    return classes.map(toClassSummary);
  }

  async get(id: string): Promise<ClassDetail> {
    const found = await this.prisma.schoolClass.findUnique({
      where: { id },
      include: { ...classInclude(), schoolYear: named, extraStudents: true },
    });
    if (!found) throw new NotFoundException('Class not found');
    const students = await this.prisma.user.findMany({
      where: inClass(found),
      select: { ...studentSelect, groups: { select: { groupId: true } } },
      orderBy: byName,
    });
    const individually = new Set(found.extraStudents.map((s) => s.studentId));
    return {
      ...toClassSummary(found),
      schoolYear: found.schoolYear,
      students: students.map((s) => ({
        ...toStudentRef(s),
        status: s.status,
        viaGroup: s.groups.some((g) => g.groupId === found.groupId),
        addedIndividually: individually.has(s.id),
      })),
    };
  }

  async create(input: CreateClassInput): Promise<ClassDetail> {
    const { id } = await this.prisma.schoolClass.create({
      data: 'groupId' in input ? { ...input, levelId: await this.levelOf(input) } : input,
    });
    return this.get(id);
  }

  async update(id: string, data: UpdateClassInput): Promise<ClassDetail> {
    const { groupId } = await this.findOrThrow(id);
    if (groupId) throw new BadRequestException("A group's class is named after its group");
    await this.prisma.schoolClass.update({ where: { id }, data });
    return this.get(id);
  }

  async remove(id: string): Promise<void> {
    await this.prisma.schoolClass.delete({ where: { id } });
  }

  async addTeachers(id: string, userIds: string[]): Promise<ClassDetail> {
    await this.findOrThrow(id);
    await assertActive(this.prisma, 'TEACHER', userIds);
    await this.prisma.classTeacher.createMany({
      data: userIds.map((teacherId) => ({ classId: id, teacherId })),
      skipDuplicates: true,
    });
    return this.get(id);
  }

  async removeTeacher(id: string, teacherId: string): Promise<ClassDetail> {
    const { count } = await this.prisma.classTeacher.deleteMany({
      where: { classId: id, teacherId },
    });
    if (count === 0) throw new NotFoundException('This teacher does not teach the class');
    return this.get(id);
  }

  async addStudents(id: string, userIds: string[]): Promise<ClassDetail> {
    const { groupId } = await this.findOrThrow(id);
    await assertActive(this.prisma, 'STUDENT', userIds);
    const viaGroup =
      groupId &&
      (await this.prisma.groupMember.count({ where: { groupId, studentId: { in: userIds } } }));
    if (viaGroup) throw new BadRequestException("The class's group already includes this student");
    await this.prisma.classStudent.createMany({
      data: userIds.map((studentId) => ({ classId: id, studentId })),
      skipDuplicates: true,
    });
    return this.get(id);
  }

  async removeStudent(id: string, studentId: string): Promise<ClassDetail> {
    const { count } = await this.prisma.classStudent.deleteMany({
      where: { classId: id, studentId },
    });
    if (count === 0) {
      throw new NotFoundException('This student was not added to the class individually');
    }
    return this.get(id);
  }

  /** The database checks that the class gets the same year and level as its group. */
  private async levelOf({ groupId, schoolYearId }: { groupId: string; schoolYearId: string }) {
    const group = await this.prisma.studentGroup.findUnique({
      where: { id: groupId, schoolYearId },
      select: { levelId: true },
    });
    if (!group) throw new BadRequestException('This group is not part of the school year');
    return group.levelId;
  }

  private async findOrThrow(id: string) {
    const found = await this.prisma.schoolClass.findUnique({ where: { id } });
    if (!found) throw new NotFoundException('Class not found');
    return found;
  }
}

export function toClassSummary(
  c: Prisma.SchoolClassGetPayload<{ include: ReturnType<typeof classInclude> }>,
): ClassSummary {
  return {
    id: c.id,
    subject: c.subject,
    level: c.level,
    group: c.group,
    name: c.name,
    teachers: c.teachers.map((t) => t.teacher),
  };
}
