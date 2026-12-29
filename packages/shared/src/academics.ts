import { z } from 'zod';

const name = z.string().trim().min(1, 'Required').max(100);
const id = z.uuid('Required');
const date = z.iso.date('Use YYYY-MM-DD');

const dateRange = { startsOn: date, endsOn: date };
const endsAfterStart = (v: { startsOn: string; endsOn: string }) => v.endsOn > v.startsOn;
const endsAfterStartError = { message: 'Must be after the start date', path: ['endsOn'] };

/** For things that are only a name: school levels and subjects. */
export const nameSchema = z.object({ name });
export type NameInput = z.infer<typeof nameSchema>;

export const schoolYearSchema = z
  .object({ name, ...dateRange })
  .refine(endsAfterStart, endsAfterStartError);
export type SchoolYearInput = z.infer<typeof schoolYearSchema>;

export const periodSchema = z
  .object({ name, levelId: id, ...dateRange })
  .refine(endsAfterStart, endsAfterStartError);
export type PeriodInput = z.infer<typeof periodSchema>;

export interface NamedItem {
  id: string;
  name: string;
}
export type SchoolLevel = NamedItem;
export type Subject = NamedItem;

export interface Period extends NamedItem {
  levelId: string;
  startsOn: string;
  endsOn: string;
}

export interface SchoolYear extends NamedItem {
  startsOn: string;
  endsOn: string;
  isCurrent: boolean;
  periods: Period[];
}
