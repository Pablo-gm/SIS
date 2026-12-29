import type { FieldPath, FieldValues, UseFormSetError } from 'react-hook-form';
import { ApiRequestError, errorMessage } from './api';

/** Shows API validation errors next to their fields, and anything else at the top of the form. */
export function applyServerErrors<T extends FieldValues>(
  err: unknown,
  setError: UseFormSetError<T>,
) {
  const fieldErrors = err instanceof ApiRequestError ? (err.body.errors ?? []) : [];
  for (const e of fieldErrors) {
    setError(e.path as FieldPath<T>, { message: e.message });
  }
  if (fieldErrors.length === 0) setError('root', { message: errorMessage(err) });
}
