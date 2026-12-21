import type { FieldErrors, UseFormRegister } from 'react-hook-form';
import type { Role } from '@sis/shared';
import { Field, Input } from '../../components/ui';

/** Form shape shared by the create and edit forms; each is validated by its own shared schema. */
export interface UserFormValues {
  role: Role;
  firstName: string;
  lastName: string;
  email: string;
  teacher?: { employeeNumber?: string; department?: string };
  parent?: { phone?: string };
  student?: { studentNumber?: string; dateOfBirth?: string; gradeLevel?: string };
}

interface Props {
  register: UseFormRegister<UserFormValues>;
  errors: FieldErrors<UserFormValues>;
}

export function BasicFields({ register, errors }: Props) {
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="First name" error={errors.firstName?.message}>
          {(p) => <Input {...p} {...register('firstName')} />}
        </Field>
        <Field label="Last name" error={errors.lastName?.message}>
          {(p) => <Input {...p} {...register('lastName')} />}
        </Field>
      </div>
      <Field label="Email" error={errors.email?.message}>
        {(p) => <Input {...p} type="email" {...register('email')} />}
      </Field>
    </>
  );
}

/** Extra fields for roles that have a profile. Renders nothing for admins. */
export function ProfileFields({ role, register, errors }: Props & { role: Role }) {
  if (role === 'TEACHER') {
    return (
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Employee number" error={errors.teacher?.employeeNumber?.message}>
          {(p) => <Input {...p} {...register('teacher.employeeNumber')} />}
        </Field>
        <Field label="Department (optional)" error={errors.teacher?.department?.message}>
          {(p) => <Input {...p} {...register('teacher.department')} />}
        </Field>
      </div>
    );
  }
  if (role === 'PARENT') {
    return (
      <Field label="Phone (optional)" error={errors.parent?.phone?.message}>
        {(p) => <Input {...p} type="tel" {...register('parent.phone')} />}
      </Field>
    );
  }
  if (role === 'STUDENT') {
    return (
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Student number" error={errors.student?.studentNumber?.message}>
          {(p) => <Input {...p} {...register('student.studentNumber')} />}
        </Field>
        <Field label="Date of birth" error={errors.student?.dateOfBirth?.message}>
          {(p) => <Input {...p} type="date" {...register('student.dateOfBirth')} />}
        </Field>
        <Field label="Grade level" error={errors.student?.gradeLevel?.message}>
          {(p) => <Input {...p} {...register('student.gradeLevel')} />}
        </Field>
      </div>
    );
  }
  return null;
}
