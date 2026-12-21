import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  CreateUserInput,
  LinkStudentInput,
  ListUsersQuery,
  Paginated,
  TemporaryPasswordResponse,
  UpdateUserInput,
  UserDetail,
  UserStatus,
  UserSummary,
} from '@sis/shared';
import { api } from '../../lib/api';

export const userKeys = {
  all: ['users'] as const,
  list: (q: Partial<ListUsersQuery>) => ['users', 'list', q] as const,
  detail: (id: string) => ['users', 'detail', id] as const,
};

export function useUsers(query: Partial<ListUsersQuery>, enabled = true) {
  return useQuery({
    queryKey: userKeys.list(query),
    queryFn: () => api<Paginated<UserSummary>>('/users', { query }),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useUser(id: string) {
  return useQuery({
    queryKey: userKeys.detail(id),
    queryFn: () => api<UserDetail>(`/users/${id}`),
  });
}

/** Invalidates lists and stores the returned user, for mutations that return a UserDetail. */
function useUserMutation<TVars>(fn: (vars: TVars) => Promise<UserDetail>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: (user) => {
      qc.setQueryData(userKeys.detail(user.id), user);
      void qc.invalidateQueries({ queryKey: ['users', 'list'] });
    },
  });
}

export function useCreateUser() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: CreateUserInput) =>
      api<TemporaryPasswordResponse>('/users', { method: 'POST', body: input }),
    onSuccess: ({ user }) => {
      qc.setQueryData(userKeys.detail(user.id), user);
      void qc.invalidateQueries({ queryKey: ['users', 'list'] });
    },
  });
}

export const useUpdateUser = (id: string) =>
  useUserMutation((input: UpdateUserInput) =>
    api<UserDetail>(`/users/${id}`, { method: 'PATCH', body: input }),
  );

export const useSetStatus = (id: string) =>
  useUserMutation((status: UserStatus) =>
    api<UserDetail>(`/users/${id}/status`, { method: 'PATCH', body: { status } }),
  );

export const useLinkStudent = (parentId: string) => {
  const qc = useQueryClient();
  return useUserMutation(async (input: LinkStudentInput) => {
    const parent = await api<UserDetail>(`/users/${parentId}/students`, {
      method: 'POST',
      body: input,
    });
    void qc.invalidateQueries({ queryKey: userKeys.detail(input.studentId) });
    return parent;
  });
};

export const useUnlinkStudent = (parentId: string) => {
  const qc = useQueryClient();
  return useUserMutation(async (studentId: string) => {
    const parent = await api<UserDetail>(`/users/${parentId}/students/${studentId}`, {
      method: 'DELETE',
    });
    void qc.invalidateQueries({ queryKey: userKeys.detail(studentId) });
    return parent;
  });
};

export function useResetPassword(id: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () =>
      api<TemporaryPasswordResponse>(`/users/${id}/reset-password`, { method: 'POST' }),
    onSuccess: ({ user }) => qc.setQueryData(userKeys.detail(user.id), user),
  });
}
