import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  AddGroupStudentsInput,
  AddPeopleInput,
  ClassDetail,
  ClassSummary,
  CreateClassInput,
  GroupDetail,
  GroupInput,
  GroupSummary,
  ListClassesQuery,
  MyClassDetail,
  MyClasses,
  NamedItem,
  NameInput,
  PeriodInput,
  SchoolYear,
  SchoolYearInput,
  UpdateClassInput,
} from '@sis/shared';
import { api } from '../../lib/api';

export const academicKeys = {
  all: ['academics'] as const,
  years: ['academics', 'years'] as const,
  groups: (yearId: string) => ['academics', 'groups', yearId] as const,
  group: (id: string) => ['academics', 'group', id] as const,
  classes: (q: ListClassesQuery) => ['academics', 'classes', q] as const,
  class: (id: string) => ['academics', 'class', id] as const,
  mine: ['academics', 'mine'] as const,
  taught: (id: string) => ['academics', 'mine', id] as const,
  names: (path: NamedPath) => ['academics', path] as const,
};

/** These records appear inside each other, so any change refetches whatever is on screen. */
function useAcademicMutation<TVars = void, TResult = unknown>(
  mutationFn: (vars: TVars) => Promise<TResult>,
  onDone?: () => void,
) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn,
    onSuccess: () => {
      onDone?.();
      return qc.invalidateQueries({ queryKey: academicKeys.all });
    },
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

export const useGroups = (schoolYearId: string) =>
  useQuery({
    queryKey: academicKeys.groups(schoolYearId),
    queryFn: () => api<GroupSummary[]>('/groups', { query: { schoolYearId } }),
    enabled: !!schoolYearId,
  });
export const useGroup = (id: string) =>
  useQuery({
    queryKey: academicKeys.group(id),
    queryFn: () => api<GroupDetail>(`/groups/${id}`),
  });
export const useCreateGroup = (schoolYearId: string) =>
  useAcademicMutation((body: GroupInput) =>
    api<GroupDetail>('/groups', { method: 'POST', body: { ...body, schoolYearId } }),
  );
export const useUpdateGroup = (id: string) =>
  useAcademicMutation((body: GroupInput) =>
    api<GroupDetail>(`/groups/${id}`, { method: 'PATCH', body }),
  );
export const useAddGroupStudents = (id: string) =>
  useAcademicMutation((body: AddGroupStudentsInput) =>
    api<GroupDetail>(`/groups/${id}/students`, { method: 'POST', body }),
  );

export const useClasses = (query: ListClassesQuery) =>
  useQuery({
    queryKey: academicKeys.classes(query),
    queryFn: () => api<ClassSummary[]>('/classes', { query }),
    enabled: !!query.schoolYearId,
  });
export const useClass = (id: string) =>
  useQuery({
    queryKey: academicKeys.class(id),
    queryFn: () => api<ClassDetail>(`/classes/${id}`),
  });
export const useCreateClass = () =>
  useAcademicMutation((body: CreateClassInput) =>
    api<ClassDetail>('/classes', { method: 'POST', body }),
  );
export const useUpdateClass = (id: string) =>
  useAcademicMutation((body: UpdateClassInput) =>
    api<ClassDetail>(`/classes/${id}`, { method: 'PATCH', body }),
  );
export const useAddToClass = (id: string, what: 'teachers' | 'students') =>
  useAcademicMutation((body: AddPeopleInput) =>
    api<ClassDetail>(`/classes/${id}/${what}`, { method: 'POST', body }),
  );

export const useMyClasses = () =>
  useQuery({ queryKey: academicKeys.mine, queryFn: () => api<MyClasses>('/my/classes') });
export const useTaughtClass = (id: string) =>
  useQuery({
    queryKey: academicKeys.taught(id),
    queryFn: () => api<MyClassDetail>(`/my/classes/${id}`),
  });

/**
 * Deletes any academic record by its API path. `onRemoved` runs before anything is refetched, so a
 * page can leave a record that no longer exists.
 */
export const useRemove = (path: string, onRemoved?: () => void) =>
  useAcademicMutation(() => api(path, { method: 'DELETE' }), onRemoved);
