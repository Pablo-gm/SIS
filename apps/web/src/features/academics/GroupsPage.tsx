import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { Alert, Button, Card, Spinner } from '../../components/ui';
import { errorMessage } from '../../lib/api';
import { useCreateGroup, useGroups, useNamedItems } from './api';
import { GroupForm } from './GroupForm';
import { SetupHint } from './SetupHint';
import { useSelectedYear, YearSelect } from './YearSelect';

export function GroupsPage() {
  const { years, year, selectYear, ...yearsQuery } = useSelectedYear();
  const levels = useNamedItems('school-levels');
  const groups = useGroups(year?.id ?? '');
  const create = useCreateGroup(year?.id ?? '');
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const error = yearsQuery.error ?? levels.error ?? groups.error;

  if (error) return <Alert>{errorMessage(error)}</Alert>;
  if (yearsQuery.isPending || !levels.data) return <Spinner />;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Groups</h1>
        {year && levels.data.length > 0 && (
          <Button onClick={() => setAdding(true)}>New group</Button>
        )}
      </div>
      {!year || levels.data.length === 0 ? (
        <SetupHint />
      ) : (
        <>
          {adding && (
            <Card title={`New group in ${year.name}`}>
              <GroupForm
                levels={levels.data}
                onSave={async (values) => {
                  const group = await create.mutateAsync(values);
                  await navigate(`/groups/${group.id}`);
                }}
                onCancel={() => setAdding(false)}
              />
            </Card>
          )}
          <Card>
            <div className="mb-4 max-w-xs">
              <YearSelect years={years} value={year.id} onChange={selectYear} />
            </div>
            {groups.isPending ? (
              <Spinner />
            ) : groups.data?.length === 0 ? (
              <p className="py-6 text-center text-sm text-slate-500">
                No groups in this school year yet.
              </p>
            ) : (
              <table className="min-w-full text-left text-sm">
                <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Group</th>
                    <th className="py-2 pr-4 font-medium">Level</th>
                    <th className="py-2 pr-4 font-medium">Grade</th>
                    <th className="py-2 pr-4 font-medium">Students</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {groups.data?.map((g) => (
                    <tr key={g.id} className="hover:bg-slate-50">
                      <td className="py-2 pr-4">
                        <Link
                          to={`/groups/${g.id}`}
                          className="font-medium text-indigo-700 hover:underline"
                        >
                          {g.name}
                        </Link>
                      </td>
                      <td className="py-2 pr-4 text-slate-600">{g.level.name}</td>
                      <td className="py-2 pr-4 text-slate-600">{g.gradeLevel}</td>
                      <td className="py-2 pr-4 text-slate-600">{g.studentCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
