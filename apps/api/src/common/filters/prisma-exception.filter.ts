import { ArgumentsHost, Catch, ExceptionFilter, HttpStatus } from '@nestjs/common';
import type { Response } from 'express';
import { Prisma } from '../../generated/prisma/client';

/** Turns common Prisma errors into HTTP responses instead of 500s. */
@Catch(Prisma.PrismaClientKnownRequestError)
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(exception: Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    switch (exception.code) {
      case 'P2002': {
        const field = uniqueField(exception.meta);
        res.status(HttpStatus.CONFLICT).json({
          statusCode: HttpStatus.CONFLICT,
          message: field ? `A record with this ${field} already exists` : 'Duplicate record',
        });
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

function uniqueField(meta: Record<string, unknown> | undefined): string | undefined {
  const target =
    meta?.target ??
    (meta?.driverAdapterError as { cause?: { constraint?: { fields?: string[] } } } | undefined)
      ?.cause?.constraint?.fields;
  if (Array.isArray(target)) return target.join(', ');
  if (typeof target === 'string') return target;
  return undefined;
}
