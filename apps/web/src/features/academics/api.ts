import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { NamedItem, NameInput, PeriodInput, SchoolYear, SchoolYearInput } from '@sis/shared';
import { api } from '../../lib/api';

export const academicKeys = {
  all: ['academics'] as const,
  years: ['academics', 'years'] as const,
  names: (path: NamedPath) => ['academics', path] as const,
};

/** These records appear inside each other, so any change refetches whatever is on screen. */
function useAcademicMutation<TVars = void, TResult = unknown>(
  mutationFn: (vars: TVars) => Promise<TResult>,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => qc.invalidateQueries({ queryKey: academicKeys.all }),
  });
}

/** School levels and subjects are both just a name, with the same endpoints. */
export type NamedPath = 'school-levels' | 'subjects';

export const useNamedItems = (path: NamedPath) =>
  useQuery({
    queryKey: academicKeys.names(path),
    queryFn: () => api<NamedItem[]>(`/${path}`),
  });
export const useSaveNamedItem = (path: NamedPath, id?: string) =>
  useAcademicMutation((body: NameInput) =>
    id
      ? api<NamedItem>(`/${path}/${id}`, { method: 'PATCH', body })
      : api<NamedItem>(`/${path}`, { method: 'POST', body }),
  );

export const useSchoolYears = () =>
  useQuery({
    queryKey: academicKeys.years,
    queryFn: () => api<SchoolYear[]>('/school-years'),
  });
export const useSaveSchoolYear = (id?: string) =>
  useAcademicMutation((body: SchoolYearInput) =>
    id
      ? api<SchoolYear>(`/school-years/${id}`, { method: 'PATCH', body })
      : api<SchoolYear>('/school-years', { method: 'POST', body }),
  );
export const useMakeCurrent = (id: string) =>
  useAcademicMutation(() => api(`/school-years/${id}/make-current`, { method: 'POST' }));
export const useSavePeriod = (yearId: string, periodId?: string) =>
  useAcademicMutation((body: PeriodInput) =>
    periodId
      ? api(`/school-years/${yearId}/periods/${periodId}`, { method: 'PATCH', body })
      : api(`/school-years/${yearId}/periods`, { method: 'POST', body }),
  );

/** Deletes any academic record by its API path. */
export const useRemove = (path: string) =>
  useAcademicMutation(() => api(path, { method: 'DELETE' }));
