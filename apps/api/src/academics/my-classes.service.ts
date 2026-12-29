import { Injectable, NotFoundException } from '@nestjs/common';
import type { ClassSummary, MyClassDetail, MyClasses } from '@sis/shared';
import type { Prisma } from '../generated/prisma/client';
import type { AuthUser } from '../common/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { classInclude, classOrder, inClass, toClassSummary } from './classes.service';
import { byName, personSelect, studentSelect, toStudentRef } from './people';

/** Classes in the current school year, for the people who teach, take or follow them. */
@Injectable()
export class MyClassesService {
  constructor(private readonly prisma: PrismaService) {}

  async list(user: AuthUser): Promise<MyClasses> {
    const schoolYear = await this.prisma.schoolYear.findFirst({
      where: { isCurrent: true },
      select: { id: true, name: true },
    });
    const result: MyClasses = { schoolYear, classes: [], children: [] };
    if (user.role === 'TEACHER') result.classes = await this.find(taughtBy(user.id));
    if (user.role === 'STUDENT') result.classes = await this.find(takenBy(user.id));
    if (user.role === 'PARENT') {
      const children = await this.prisma.user.findMany({
        where: { guardians: { some: { parentId: user.id } } },
        select: personSelect,
        orderBy: byName,
      });
      result.children = await Promise.all(
        children.map(async (student) => ({
          student,
          classes: await this.find(takenBy(student.id)),
        })),
      );
    }
    return result;
  }

  /** One class with its students, if this teacher teaches it. */
  async getTaught(teacherId: string, id: string): Promise<MyClassDetail> {
    const found = await this.prisma.schoolClass.findFirst({
      where: { id, schoolYear: { isCurrent: true }, ...taughtBy(teacherId) },
      include: classInclude(true),
    });
    if (!found) throw new NotFoundException('Class not found');
    const students = await this.prisma.user.findMany({
      where: { ...inClass(found), status: 'ACTIVE' },
      select: studentSelect,
      orderBy: byName,
    });
    return { ...toClassSummary(found), students: students.map(toStudentRef) };
  }

  private async find(where: Prisma.SchoolClassWhereInput): Promise<ClassSummary[]> {
    const classes = await this.prisma.schoolClass.findMany({
      where: { ...where, schoolYear: { isCurrent: true } },
      include: classInclude(true),
      orderBy: classOrder,
    });
    return classes.map(toClassSummary);
  }
}

const taughtBy = (teacherId: string): Prisma.SchoolClassWhereInput => ({
  teachers: { some: { teacherId } },
});
const takenBy = (studentId: string): Prisma.SchoolClassWhereInput => ({
  OR: [{ extraStudents: { some: { studentId } } }, { group: { members: { some: { studentId } } } }],
});
