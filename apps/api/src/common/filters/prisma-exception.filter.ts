import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import type { Request, Response } from 'express';
import { Prisma } from '../../generated/prisma/client';

/** Unique constraints on fields people fill in; `path` is the field's place in the request body. */
const UNIQUE_FIELDS: Record<string, { label: string; path: string; message?: string } | undefined> =
  {
    users_email_key: { label: 'email', path: 'email' },
    teacher_profiles_employeeNumber_key: {
      label: 'employee number',
      path: 'teacher.employeeNumber',
    },
    student_profiles_studentNumber_key: { label: 'student number', path: 'student.studentNumber' },
    school_levels_name_key: { label: 'name', path: 'name' },
    school_years_name_key: { label: 'name', path: 'name' },
    periods_schoolYearId_levelId_name_key: { label: 'name', path: 'name' },
    subjects_name_key: { label: 'name', path: 'name' },
    groups_schoolYearId_name_key: { label: 'name', path: 'name' },
    classes_schoolYearId_subjectId_name_key: { label: 'name', path: 'name' },
    classes_groupId_subjectId_key: {
      label: 'subject',
      path: 'subjectId',
      message: 'This group already has a class in this subject',
    },
  };

/** Turns common Prisma errors into HTTP responses instead of 500s. */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    switch (exception.code) {
      case 'P2002': {
        const field = UNIQUE_FIELDS[uniqueConstraint(exception.meta) ?? ''];
        const message = field
          ? (field.message ?? `This ${field.label} is already in use`)
          : 'Duplicate record';
        res.status(HttpStatus.CONFLICT).json({
          statusCode: HttpStatus.CONFLICT,
          message,
          // Same shape as validation errors, so forms can show it next to the field.
          ...(field && { errors: [{ path: field.path, message }] }),
        });
        return;
      }
      case 'P2003': {
        // A foreign key: something still points at a deleted record, or a new one points at nothing.
        const deleting = host.switchToHttp().getRequest<Request>().method === 'DELETE';
        const statusCode = deleting ? HttpStatus.CONFLICT : HttpStatus.BAD_REQUEST;
        const message = deleting
          ? "This is still in use, so it can't be deleted"
          : 'Something you selected no longer exists';
        res.status(statusCode).json({ statusCode, message });
        return;
      }
      case 'P2025':
        res
          .status(HttpStatus.NOT_FOUND)
          .json({ statusCode: HttpStatus.NOT_FOUND, message: 'Record not found' });
        return;
      default:
        res
          .status(HttpStatus.INTERNAL_SERVER_ERROR)
          .json({ statusCode: HttpStatus.INTERNAL_SERVER_ERROR, message: 'Database error' });
    }
  }
}

/** The name of the violated constraint, as reported by the PostgreSQL driver adapter. */
function uniqueConstraint(meta: Record<string, unknown> | undefined): string | undefined {
  const error = meta?.driverAdapterError as
    { cause?: { constraint?: { index?: string } } } | undefined;
  return error?.cause?.constraint?.index;
}
