import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ROLES, type Role, USER_STATUSES, type UserStatus } from '@sis/shared';
import { Alert, Badge, Button, Card, Input, Select } from '../../components/ui';
import { errorMessage } from '../../lib/api';
import { useUsers } from './api';
import { fullName, roleColor, roleLabel, statusColor } from './display';

const PAGE_SIZE = 20;

export function UsersListPage() {
  const [params, setParams] = useSearchParams();
  const role = (params.get('role') as Role | null) ?? undefined;
  const status = (params.get('status') as UserStatus | null) ?? undefined;
  const page = Number(params.get('page') ?? '1');
  const [search, setSearch] = useState(params.get('search') ?? '');
  const debouncedSearch = useDebounced(search, 300);

  const update = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next, { replace: true });
  };

  useEffect(() => {
    if ((params.get('search') ?? '') !== debouncedSearch)
      update({ search: debouncedSearch || undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const { data, isPending, error } = useUsers({
    role,
    status,
    search: debouncedSearch || undefined,
    page,
    pageSize: PAGE_SIZE,
  });
  const totalPages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Users</h1>
        <Link to="/users/new">
          <Button>New user</Button>
        </Link>
      </div>

      <Card>
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <Input
            placeholder="Search name or email"
            aria-label="Search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Select
            aria-label="Role"
            value={role ?? ''}
            onChange={(e) => update({ role: e.target.value || undefined })}
          >
            <option value="">All roles</option>
            {ROLES.map((r) => (
              <option key={r} value={r}>
                {roleLabel(r)}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Status"
            value={status ?? ''}
            onChange={(e) => update({ status: e.target.value || undefined })}
          >
            <option value="">All statuses</option>
            {USER_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s === 'ACTIVE' ? 'Active' : 'Disabled'}
              </option>
            ))}
          </Select>
        </div>

        {error && <Alert>{errorMessage(error)}</Alert>}
        {isPending ? (
          <p className="py-6 text-center text-sm text-slate-500">Loading…</p>
        ) : data && data.items.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-500">No users match these filters.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                <tr>
                  <th className="py-2 pr-4 font-medium">Name</th>
                  <th className="py-2 pr-4 font-medium">Email</th>
                  <th className="py-2 pr-4 font-medium">Role</th>
                  <th className="py-2 pr-4 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data?.items.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="py-2 pr-4">
                      <Link
                        to={`/users/${u.id}`}
                        className="font-medium text-indigo-700 hover:underline"
                      >
                        {fullName(u)}
                      </Link>
                    </td>
                    <td className="py-2 pr-4 text-slate-600">{u.email}</td>
                    <td className="py-2 pr-4">
                      <Badge color={roleColor(u.role)}>{roleLabel(u.role)}</Badge>
                    </td>
                    <td className="py-2 pr-4">
                      <Badge color={statusColor(u.status)}>
                        {u.status === 'ACTIVE' ? 'Active' : 'Disabled'}
                      </Badge>
                      {u.mustChangePassword && (
                        <span className="ml-2">
                          <Badge color="amber">Pending first login</Badge>
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {data && data.total > 0 && (
          <div className="mt-4 flex items-center justify-between text-sm text-slate-600">
            <span>
              {data.total} user{data.total === 1 ? '' : 's'} · page {page} of {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                disabled={page <= 1}
                onClick={() => update({ page: String(page - 1) })}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => update({ page: String(page + 1) })}
              >
                Next
              </Button>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}
