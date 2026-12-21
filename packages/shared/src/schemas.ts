import { z } from 'zod';
import { RELATIONSHIPS, ROLES, USER_STATUSES } from './roles';

const name = z.string().trim().min(1, 'Required').max(100);
const email = z.string().trim().toLowerCase().pipe(z.email('Invalid email'));
export const passwordSchema = z
  .string()
  .min(10, 'At least 10 characters')
  .max(128)
  .regex(/[a-z]/, 'Needs a lowercase letter')
  .regex(/[A-Z]/, 'Needs an uppercase letter')
  .regex(/[0-9]/, 'Needs a number');

export const loginSchema = z.object({
  email,
  password: z.string().min(1, 'Required'),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Required'),
    newPassword: passwordSchema,
  })
  .refine((v) => v.currentPassword !== v.newPassword, {
    message: 'New password must be different',
    path: ['newPassword'],
  });
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const teacherProfileSchema = z.object({
  employeeNumber: z.string().trim().min(1, 'Required').max(50),
  department: z.string().trim().max(100).optional(),
});

export const parentProfileSchema = z.object({
  phone: z.string().trim().max(30).optional(),
});

export const studentProfileSchema = z.object({
  studentNumber: z.string().trim().min(1, 'Required').max(50),
  dateOfBirth: z.iso.date('Use YYYY-MM-DD'),
  gradeLevel: z.string().trim().min(1, 'Required').max(20),
});

const baseUser = { firstName: name, lastName: name, email };

export const createUserSchema = z.discriminatedUnion('role', [
  z.object({ ...baseUser, role: z.literal('SUPER_ADMIN') }),
  z.object({ ...baseUser, role: z.literal('ADMIN') }),
  z.object({ ...baseUser, role: z.literal('TEACHER'), teacher: teacherProfileSchema }),
  z.object({ ...baseUser, role: z.literal('PARENT'), parent: parentProfileSchema }),
  z.object({ ...baseUser, role: z.literal('STUDENT'), student: studentProfileSchema }),
]);
export type CreateUserInput = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  firstName: name.optional(),
  lastName: name.optional(),
  email: email.optional(),
  teacher: teacherProfileSchema.partial().optional(),
  parent: parentProfileSchema.partial().optional(),
  student: studentProfileSchema.partial().optional(),
});
export type UpdateUserInput = z.infer<typeof updateUserSchema>;

export const updateStatusSchema = z.object({ status: z.enum(USER_STATUSES) });
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;

export const listUsersQuerySchema = z.object({
  role: z.enum(ROLES).optional(),
  status: z.enum(USER_STATUSES).optional(),
  search: z.string().trim().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
});
export type ListUsersQuery = z.infer<typeof listUsersQuerySchema>;

export const linkStudentSchema = z.object({
  studentId: z.uuid(),
  relationship: z.enum(RELATIONSHIPS),
});
export type LinkStudentInput = z.infer<typeof linkStudentSchema>;
