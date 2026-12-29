import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { ALREADY_IN_GROUP } from '@sis/shared';
import { Alert, Button, Card, Spinner } from '../../components/ui';
import { ApiRequestError, errorMessage } from '../../lib/api';
import { fullName } from '../users/display';
import { AddPeople } from './AddPeople';
import { useAddGroupStudents, useClasses, useGroup, useNamedItems, useUpdateGroup } from './api';
import { ClassTable } from './ClassTable';
import { GroupForm } from './GroupForm';
import { RemoveButton } from './RemoveButton';
import { StudentRow } from './StudentRow';

export function GroupDetailPage() {
  const { id = '' } = useParams();
  // The key starts afresh for each group, so an open form never carries over.
  return <GroupDetailContent key={id} id={id} />;
}

function GroupDetailContent({ id }: { id: string }) {
  const { data: group, isPending, error } = useGroup(id);
  const levels = useNamedItems('school-levels');
  const classes = useClasses({ schoolYearId: group?.schoolYearId ?? '', groupId: id });
  const update = useUpdateGroup(id);
  const addStudents = useAddGroupStudents(id);
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);

  if (isPending) return <Spinner />;
  if (error) return <Alert>{errorMessage(error)}</Alert>;
  const listPath = `/groups?year=${group.schoolYearId}`;

  const add = async (userIds: string[]) => {
    try {
      await addStudents.mutateAsync({ userIds, move: false });
      return true;
    } catch (err) {
      if (!(err instanceof ApiRequestError && err.body.code === ALREADY_IN_GROUP)) throw err;
      if (!window.confirm(`${err.message}. Move to ${group.name}?`)) return false;
      await addStudents.mutateAsync({ userIds, move: true });
      return true;
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to={listPath} className="text-sm text-slate-600 hover:underline">
        ← Back to groups
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{group.name}</h1>
          <p className="text-sm text-slate-600">
            {group.schoolYear.name} · {group.level.name} · Grade {group.gradeLevel}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="secondary" disabled={!levels.data} onClick={() => setEditing(true)}>
            Edit
          </Button>
          <RemoveButton
            path={`/groups/${id}`}
            name={group.name}
            confirm={`Delete ${group.name}?`}
            onRemoved={() => void navigate(listPath)}
          />
        </div>
      </div>

      {editing && levels.data && (
        <Card title="Edit group">
          <GroupForm
            group={group}
            levels={levels.data}
            onSave={async (values) => {
              await update.mutateAsync(values);
              setEditing(false);
            }}
            onCancel={() => setEditing(false)}
          />
        </Card>
      )}

      <Card title={`Students (${group.studentCount})`}>
        {group.students.length === 0 && (
          <p className="mb-4 text-sm text-slate-500">No students yet.</p>
        )}
        <ul className="mb-4 divide-y divide-slate-100">
          {group.students.map((s) => (
            <StudentRow key={s.id} student={s}>
              <RemoveButton
                path={`/groups/${id}/students/${s.id}`}
                label="Remove"
                name={fullName(s)}
                confirm={`Remove ${fullName(s)} from ${group.name} and all of its classes?`}
              />
            </StudentRow>
          ))}
        </ul>
        <AddPeople role="STUDENT" excludeIds={group.students.map((s) => s.id)} onAdd={add} />
      </Card>

      <Card
        title="Classes"
        actions={
          <Link to={`/classes?year=${group.schoolYearId}&group=${id}`}>
            <Button variant="secondary">Manage classes</Button>
          </Link>
        }
      >
        {classes.error && <Alert>{errorMessage(classes.error)}</Alert>}
        <ClassTable classes={classes.data ?? []} empty="This group has no classes yet." />
      </Card>
    </div>
  );
}
