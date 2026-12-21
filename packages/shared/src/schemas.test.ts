import { describe, expect, it } from 'vitest';
import { createUserSchema, passwordSchema } from './schemas';

describe('createUserSchema', () => {
  const base = { firstName: 'Ana', lastName: 'Lopez', email: ' Ana@School.edu ' };

  it('normalizes email', () => {
    const r = createUserSchema.parse({ ...base, role: 'ADMIN' });
    expect(r.email).toBe('ana@school.edu');
  });

  it('requires a student profile for students', () => {
    expect(createUserSchema.safeParse({ ...base, role: 'STUDENT' }).success).toBe(false);
    expect(
      createUserSchema.safeParse({
        ...base,
        role: 'STUDENT',
        student: { studentNumber: 'S1', dateOfBirth: '2012-04-01', gradeLevel: '7' },
      }).success,
    ).toBe(true);
  });

  it('rejects unknown roles', () => {
    expect(createUserSchema.safeParse({ ...base, role: 'JANITOR' }).success).toBe(false);
  });
});

describe('passwordSchema', () => {
  it('enforces complexity', () => {
    expect(passwordSchema.safeParse('short').success).toBe(false);
    expect(passwordSchema.safeParse('alllowercase1').success).toBe(false);
    expect(passwordSchema.safeParse('GoodPassword1').success).toBe(true);
  });
});
