import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { PeriodInput, SchoolYear, SchoolYearInput } from '@sis/shared';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { parseRange, toIsoDate } from './dates';
import { findPeriodProblem } from './period-rules';

const withPeriods = {
  periods: { orderBy: [{ startsOn: 'asc' }, { name: 'asc' }] },
} satisfies Prisma.SchoolYearInclude;

@Injectable()
export class SchoolYearsService {
  constructor(private readonly prisma: PrismaService) {}

  async list(): Promise<SchoolYear[]> {
    const years = await this.prisma.schoolYear.findMany({
      include: withPeriods,
      orderBy: [{ startsOn: 'desc' }, { name: 'asc' }],
    });
    return years.map(toSchoolYear);
  }

  create({ name, ...range }: SchoolYearInput): Promise<SchoolYear> {
    return this.change(async (tx) => {
      const isCurrent = (await tx.schoolYear.count()) === 0;
      const { id } = await tx.schoolYear.create({
        data: { name, ...parseRange(range), isCurrent },
      });
      return id;
    });
  }

  update(id: string, { name, ...range }: SchoolYearInput): Promise<SchoolYear> {
    return this.change(async (tx) => {
      await tx.schoolYear.update({ where: { id }, data: { name, ...parseRange(range) } });
      return id;
    });
  }

  makeCurrent(id: string): Promise<SchoolYear> {
    return this.change(async (tx) => {
      await tx.schoolYear.updateMany({ where: { isCurrent: true }, data: { isCurrent: false } });
      await tx.schoolYear.update({ where: { id }, data: { isCurrent: true } });
      return id;
    });
  }

  async remove(id: string): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await this.lock(tx);
      const { isCurrent } = await this.findOrThrow(tx, id);
      if (isCurrent && (await tx.schoolYear.count()) > 1) {
        throw new BadRequestException('Make another school year current before deleting this one');
      }
      await tx.schoolYear.delete({ where: { id } });
    });
  }

  addPeriod(id: string, { name, levelId, ...range }: PeriodInput): Promise<SchoolYear> {
    return this.change(async (tx) => {
      await this.findOrThrow(tx, id);
      await tx.period.create({
        data: { schoolYearId: id, levelId, name, ...parseRange(range) },
      });
      return id;
    });
  }

  updatePeriod(id: string, periodId: string, { name, levelId, ...range }: PeriodInput) {
    return this.change(async (tx) => {
      await tx.period.update({
        where: { id: periodId, schoolYearId: id },
        data: { levelId, name, ...parseRange(range) },
      });
      return id;
    });
  }

  removePeriod(id: string, periodId: string): Promise<SchoolYear> {
    return this.change(async (tx) => {
      await tx.period.delete({ where: { id: periodId, schoolYearId: id } });
      return id;
    });
  }

  /**
   * Makes a change to one year, then checks its periods and rolls back if they no longer fit.
   * `work` returns the id of the year it changed.
   */
  private async change(work: (tx: Prisma.TransactionClient) => Promise<string>) {
    const year = await this.prisma.$transaction(async (tx) => {
      await this.lock(tx);
      const changed = await this.findOrThrow(tx, await work(tx));
      const problem = findPeriodProblem(changed, changed.periods);
      if (problem) throw new BadRequestException(problem);
      return changed;
    });
    return toSchoolYear(year);
  }

  /**
   * Makes changes to school years take turns, so two at once can't leave two current years or
   * overlapping periods. Reading, and adding groups or classes, isn't held up.
   */
  private async lock(tx: Prisma.TransactionClient) {
    await tx.$executeRaw`LOCK TABLE school_years IN SHARE ROW EXCLUSIVE MODE`;
  }

  private async findOrThrow(tx: Prisma.TransactionClient, id: string) {
    const year = await tx.schoolYear.findUnique({ where: { id }, include: withPeriods });
    if (!year) throw new NotFoundException('School year not found');
    return year;
  }
}

function toSchoolYear(y: Prisma.SchoolYearGetPayload<{ include: typeof withPeriods }>): SchoolYear {
  return {
    id: y.id,
    name: y.name,
    startsOn: toIsoDate(y.startsOn),
    endsOn: toIsoDate(y.endsOn),
    isCurrent: y.isCurrent,
    periods: y.periods.map((p) => ({
      id: p.id,
      name: p.name,
      levelId: p.levelId,
      startsOn: toIsoDate(p.startsOn),
      endsOn: toIsoDate(p.endsOn),
    })),
  };
}
