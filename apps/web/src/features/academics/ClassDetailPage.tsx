import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useParams } from 'react-router';
import {
  type ClassDetail,
  classLabel,
  type SchoolLevel,
  type UpdateClassInput,
  updateClassSchema,
} from '@sis/shared';
import { Alert, Button, Card, Field, Input, Select, Spinner } from '../../components/ui';
import { errorMessage } from '../../lib/api';
import { applyServerErrors } from '../../lib/serverErrors';
import { fullName } from '../users/display';
import { AddPeople } from './AddPeople';
import { useAddToClass, useClass, useNamedItems, useUpdateClass } from './api';
import { FormActions } from './FormActions';
import { RemoveButton } from './RemoveButton';
import { StudentRow } from './StudentRow';

export function ClassDetailPage() {
  const { id = '' } = useParams();
  // The key starts afresh for each class, so an open form never carries over.
  return <ClassDetailContent key={id} id={id} />;
}

function ClassDetailContent({ id }: { id: string }) {
  const { data: cls, isPending, error } = useClass(id);
  const levels = useNamedItems('school-levels');
  const addTeachers = useAddToClass(id, 'teachers');
  const addStudents = useAddToClass(id, 'students');
  const navigate = useNavigate();
  const [editing, setEditing] = useState(false);

  if (isPending) return <Spinner />;
  if (error) return <Alert>{errorMessage(error)}</Alert>;
  const label = classLabel(cls);
  const listPath = `/classes?year=${cls.schoolYear.id}`;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to={listPath} className="text-sm text-slate-600 hover:underline">
        ← Back to classes
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{label}</h1>
          <p className="text-sm text-slate-600">
            {cls.schoolYear.name} · {cls.level.name}
            {cls.group && (
              <>
                {' · Group '}
                <Link to={`/groups/${cls.group.id}`} className="text-indigo-700 hover:underline">
                  {cls.group.name}
                </Link>
              </>
            )}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {!cls.group && (
            <Button variant="secondary" disabled={!levels.data} onClick={() => setEditing(true)}>
              Edit
            </Button>
          )}
          <RemoveButton
            path={`/classes/${id}`}
            name={label}
            confirm={`Delete ${label}? Its teachers and individually added students will be removed from it.`}
            onRemoved={() => void navigate(listPath)}
          />
        </div>
      </div>

      {editing && levels.data && (
        <Card title="Edit class">
          <EditClassForm cls={cls} levels={levels.data} onDone={() => setEditing(false)} />
        </Card>
      )}

      <Card title="Teachers">
        {cls.teachers.length === 0 && (
          <p className="mb-4 text-sm text-slate-500">No teachers yet.</p>
        )}
        <ul className="mb-4 divide-y divide-slate-100">
          {cls.teachers.map((t) => (
            <li key={t.id} className="flex items-center justify-between py-2">
              <Link
                to={`/users/${t.id}`}
                className="text-sm font-medium text-indigo-700 hover:underline"
              >
                {fullName(t)}
              </Link>
              <div className="flex items-center gap-1">
                <RemoveButton
                  path={`/classes/${id}/teachers/${t.id}`}
                  label="Remove"
                  name={fullName(t)}
                  confirm={`Remove ${fullName(t)} from ${label}?`}
                />
              </div>
            </li>
          ))}
        </ul>
        <AddPeople
          role="TEACHER"
          excludeIds={cls.teachers.map((t) => t.id)}
          onAdd={(userIds) => addTeachers.mutateAsync({ userIds }).then(() => true)}
        />
      </Card>

      <Card title={`Students (${cls.students.length})`}>
        {cls.students.length === 0 && (
          <p className="mb-4 text-sm text-slate-500">No students yet.</p>
        )}
        <ul className="mb-4 divide-y divide-slate-100">
          {cls.students.map((s) => (
            <StudentRow
              key={s.id}
              student={s}
              note={[
                s.viaGroup && `From group ${cls.group?.name}`,
                s.addedIndividually && 'Added individually',
              ]
                .filter(Boolean)
                .join(' · ')}
            >
              {s.addedIndividually && (
                <RemoveButton
                  path={`/classes/${id}/students/${s.id}`}
                  label="Remove"
                  name={fullName(s)}
                  confirm={
                    s.viaGroup
                      ? `Remove ${fullName(s)}'s individual enrollment? They stay in the class through ${cls.group?.name}.`
                      : `Remove ${fullName(s)} from ${label}?`
                  }
                />
              )}
            </StudentRow>
          ))}
        </ul>
        <AddPeople
          role="STUDENT"
          excludeIds={cls.students.map((s) => s.id)}
          onAdd={(userIds) => addStudents.mutateAsync({ userIds }).then(() => true)}
        />
      </Card>
    </div>
  );
}

function EditClassForm({
  cls,
  levels,
  onDone,
}: {
  cls: ClassDetail;
  levels: SchoolLevel[];
  onDone: () => void;
}) {
  const update = useUpdateClass(cls.id);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<UpdateClassInput>({
    resolver: zodResolver(updateClassSchema),
    defaultValues: { name: cls.name ?? '', levelId: cls.level.id },
  });
  const onSubmit = handleSubmit(async (values) => {
    try {
      await update.mutateAsync(values);
      onDone();
    } catch (err) {
      applyServerErrors(err, setError);
    }
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {errors.root && <Alert>{errors.root.message}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Class name" error={errors.name?.message}>
          {(p) => <Input {...p} {...register('name')} />}
        </Field>
        <Field label="Level" error={errors.levelId?.message}>
          {(p) => (
            <Select {...p} {...register('levelId')}>
              {levels.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
      </div>
      <FormActions isSubmitting={isSubmitting} onCancel={onDone} />
    </form>
  );
}
