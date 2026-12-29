import { z } from 'zod';
import type { UserStatus } from './roles';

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

export const groupSchema = z.object({
  name,
  levelId: id,
  gradeLevel: z.string().trim().min(1, 'Required').max(20),
});
export type GroupInput = z.infer<typeof groupSchema>;
export const createGroupSchema = groupSchema.extend({ schoolYearId: id });
export type CreateGroupInput = z.infer<typeof createGroupSchema>;

/** A class belongs to a group, or stands alone and then needs a name and a level of its own. */
export const createClassSchema = z.union([
  z.strictObject({ schoolYearId: id, subjectId: id, groupId: id }),
  z.strictObject({ schoolYearId: id, subjectId: id, name, levelId: id }),
]);
export type CreateClassInput = z.infer<typeof createClassSchema>;
/** Only for classes without a group: the others take everything from it. */
export const updateClassSchema = z.object({ name, levelId: id });
export type UpdateClassInput = z.infer<typeof updateClassSchema>;

export const addPeopleSchema = z.object({ userIds: z.array(z.uuid()).min(1).max(100) });
export type AddPeopleInput = z.infer<typeof addPeopleSchema>;
export const addGroupStudentsSchema = addPeopleSchema.extend({
  /** Take students out of the group they already have this year, instead of refusing. */
  move: z.boolean().default(false),
});
export type AddGroupStudentsInput = z.infer<typeof addGroupStudentsSchema>;
/** Error code when `move` is needed. */
export const ALREADY_IN_GROUP = 'ALREADY_IN_GROUP';

export const listGroupsQuerySchema = z.object({ schoolYearId: id });
export type ListGroupsQuery = z.infer<typeof listGroupsQuerySchema>;
export const listClassesQuerySchema = z.object({
  schoolYearId: id,
  groupId: id.optional(),
  subjectId: id.optional(),
});
export type ListClassesQuery = z.infer<typeof listClassesQuerySchema>;

export interface PersonRef {
  id: string;
  firstName: string;
  lastName: string;
}
export interface StudentRef extends PersonRef {
  studentNumber: string;
}

export interface GroupSummary extends NamedItem {
  schoolYearId: string;
  gradeLevel: string;
  level: SchoolLevel;
  studentCount: number;
}
export interface GroupDetail extends GroupSummary {
  schoolYear: NamedItem;
  students: (StudentRef & { status: UserStatus })[];
}

export interface ClassSummary {
  id: string;
  subject: Subject;
  level: SchoolLevel;
  group: NamedItem | null;
  /** Set when there is no group. */
  name: string | null;
  teachers: PersonRef[];
}
export interface ClassStudentEntry extends StudentRef {
  status: UserStatus;
  /** How the student got into the class. Both can be true. */
  viaGroup: boolean;
  addedIndividually: boolean;
}
export interface ClassDetail extends ClassSummary {
  schoolYear: NamedItem;
  students: ClassStudentEntry[];
}

/** "Math · 6-A", or "Robotics · Section 1" for a class without a group. */
export function classLabel(c: Pick<ClassSummary, 'subject' | 'group' | 'name'>): string {
  return `${c.subject.name} · ${c.group?.name ?? c.name}`;
}

/** What a teacher, student or parent sees of the current school year. */
export interface MyClasses {
  /** Null if the school has no current year yet. */
  schoolYear: NamedItem | null;
  /** A teacher's or student's own classes. Empty for parents. */
  classes: ClassSummary[];
  /** For parents: each linked child's classes. */
  children: { student: PersonRef; classes: ClassSummary[] }[];
}

/** A teacher's view of a class they teach. */
export interface MyClassDetail extends ClassSummary {
  students: StudentRef[];
}
