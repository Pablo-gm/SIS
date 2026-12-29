import { describe, expect, it } from 'vitest';
import { classLabel, createClassSchema, periodSchema, schoolYearSchema } from './academics';

const id = '6f1c1b5e-3d0f-4c56-9a39-0d5b0a9f1c11';

describe('date ranges', () => {
  const year = { name: '2026-27', startsOn: '2026-08-01', endsOn: '2027-06-30' };

  it('must end after they start', () => {
    expect(schoolYearSchema.safeParse(year).success).toBe(true);
    const backwards = schoolYearSchema.safeParse({ ...year, endsOn: '2026-07-01' });
    expect(backwards.error?.issues[0]?.path).toEqual(['endsOn']);
    expect(periodSchema.safeParse({ ...year, levelId: id, endsOn: year.startsOn }).success).toBe(
      false,
    );
  });

  it('must be real dates', () => {
    expect(schoolYearSchema.safeParse({ ...year, startsOn: '2026-02-30' }).success).toBe(false);
  });
});

describe('createClassSchema', () => {
  const base = { schoolYearId: id, subjectId: id };

  it('needs either a group, or a name and level', () => {
    expect(createClassSchema.safeParse({ ...base, groupId: id }).success).toBe(true);
    expect(createClassSchema.safeParse({ ...base, name: 'A', levelId: id }).success).toBe(true);
    expect(createClassSchema.safeParse(base).success).toBe(false);
    expect(createClassSchema.safeParse({ ...base, name: 'A' }).success).toBe(false);
    expect(createClassSchema.safeParse({ ...base, groupId: id, name: 'A' }).success).toBe(false);
  });
});

it('labels classes by group or by name', () => {
  const math = { id, name: 'Math' };
  expect(classLabel({ subject: math, group: { id, name: '6-A' }, name: null })).toBe('Math · 6-A');
  expect(classLabel({ subject: math, group: null, name: 'Club' })).toBe('Math · Club');
});
