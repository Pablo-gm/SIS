import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate, useSearchParams } from 'react-router';
import type { GroupSummary, SchoolLevel, SchoolYear, Subject } from '@sis/shared';
import { Alert, Button, Card, Field, Input, Select, Spinner } from '../../components/ui';
import { errorMessage } from '../../lib/api';
import { applyServerErrors } from '../../lib/serverErrors';
import { useClasses, useCreateClass, useGroups, useNamedItems } from './api';
import { ClassTable } from './ClassTable';
import { FormActions } from './FormActions';
import { SetupHint } from './SetupHint';
import { useSelectedYear, YearSelect } from './YearSelect';

export function ClassesPage() {
  const { years, year, selectYear, ...yearsQuery } = useSelectedYear();
  const [params, setParams] = useSearchParams();
  const groupId = params.get('group') ?? '';
  const subjectId = params.get('subject') ?? '';
  const levels = useNamedItems('school-levels');
  const subjects = useNamedItems('subjects');
  const groups = useGroups(year?.id ?? '');
  const classes = useClasses({
    schoolYearId: year?.id ?? '',
    groupId: groupId || undefined,
    subjectId: subjectId || undefined,
  });
  const [adding, setAdding] = useState(false);
  const error = yearsQuery.error ?? levels.error ?? subjects.error ?? groups.error ?? classes.error;

  const setFilter = (key: 'group' | 'subject', value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };

  if (error) return <Alert>{errorMessage(error)}</Alert>;
  if (yearsQuery.isPending || !levels.data || !subjects.data) return <Spinner />;
  if (!year || levels.data.length === 0) {
    return (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold">Classes</h1>
        <SetupHint />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">Classes</h1>
        {subjects.data.length > 0 && groups.data && (
          <Button onClick={() => setAdding(true)}>New class</Button>
        )}
      </div>
      {subjects.data.length === 0 && (
        <Alert tone="info">
          Add at least one{' '}
          <Link to="/subjects" className="font-medium underline">
            subject
          </Link>{' '}
          before creating classes.
        </Alert>
      )}
      {adding && groups.data && (
        <Card title={`New class in ${year.name}`}>
          <ClassForm
            // The options depend on the year.
            key={year.id}
            year={year}
            groups={groups.data}
            subjects={subjects.data}
            levels={levels.data}
            defaultGroupId={groupId}
            onCancel={() => setAdding(false)}
          />
        </Card>
      )}
      <Card>
        <div className="mb-4 grid gap-3 sm:grid-cols-3">
          <YearSelect years={years} value={year.id} onChange={selectYear} />
          <Select
            aria-label="Group"
            value={groupId}
            onChange={(e) => setFilter('group', e.target.value)}
          >
            <option value="">All groups</option>
            {groups.data?.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Subject"
            value={subjectId}
            onChange={(e) => setFilter('subject', e.target.value)}
          >
            <option value="">All subjects</option>
            {subjects.data.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </Select>
        </div>
        {classes.isPending ? (
          <Spinner />
        ) : (
          <ClassTable classes={classes.data ?? []} empty="No classes match these filters." />
        )}
      </Card>
    </div>
  );
}

interface ClassFormValues {
  subjectId: string;
  /** Empty for a class without a group. */
  groupId: string;
  name: string;
  levelId: string;
}

function ClassForm({
  year,
  groups,
  subjects,
  levels,
  defaultGroupId,
  onCancel,
}: {
  year: SchoolYear;
  groups: GroupSummary[];
  subjects: Subject[];
  levels: SchoolLevel[];
  defaultGroupId: string;
  onCancel: () => void;
}) {
  const create = useCreateClass();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<ClassFormValues>({
    defaultValues: {
      subjectId: '',
      groupId: groups.some((g) => g.id === defaultGroupId) ? defaultGroupId : (groups[0]?.id ?? ''),
      name: '',
      levelId: levels[0]?.id ?? '',
    },
  });
  const standsAlone = !watch('groupId');

  const onSubmit = handleSubmit(async ({ subjectId, groupId, name, levelId }) => {
    try {
      const base = { schoolYearId: year.id, subjectId };
      const created = await create.mutateAsync(
        groupId ? { ...base, groupId } : { ...base, name, levelId },
      );
      await navigate(`/classes/${created.id}`);
    } catch (err) {
      applyServerErrors(err, setError);
    }
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {errors.root && <Alert>{errors.root.message}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Subject" error={errors.subjectId?.message}>
          {(p) => (
            <Select {...p} {...register('subjectId', { required: 'Required' })}>
              <option value="">Choose a subject</option>
              {subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field
          label="Group"
          hint={
            standsAlone
              ? 'Students are added to this class one by one.'
              : "All of the group's students take this class."
          }
        >
          {(p) => (
            <Select {...p} {...register('groupId')}>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
              <option value="">No group (elective)</option>
            </Select>
          )}
        </Field>
        {standsAlone && (
          <>
            <Field label="Class name" error={errors.name?.message}>
              {(p) => (
                <Input
                  {...p}
                  placeholder="Section 1"
                  maxLength={100}
                  {...register('name', { validate: (v) => !!v?.trim() || 'Required' })}
                />
              )}
            </Field>
            <Field label="Level" hint="Decides which periods the class follows.">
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
          </>
        )}
      </div>
      <FormActions isSubmitting={isSubmitting} onCancel={onCancel} />
    </form>
  );
}
