import type { FieldPath, UseFormSetError } from 'react-hook-form';
import { ApiRequestError, errorMessage } from '../../lib/api';
import type { UserFormValues } from './UserFields';

/** Shows API validation errors next to their fields, and anything else at the top of the form. */
export function applyServerErrors(err: unknown, setError: UseFormSetError<UserFormValues>) {
  const fieldErrors = err instanceof ApiRequestError ? (err.body.errors ?? []) : [];
  for (const e of fieldErrors) {
    setError(e.path as FieldPath<UserFormValues>, { message: e.message });
  }
  if (fieldErrors.length === 0) setError('root', { message: errorMessage(err) });
}
