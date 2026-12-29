import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  type Period,
  type PeriodInput,
  periodSchema,
  type SchoolLevel,
  type SchoolYear,
  type SchoolYearInput,
  schoolYearSchema,
} from '@sis/shared';
import { Alert, Badge, Button, Card, Field, Input, Select, Spinner } from '../../components/ui';
import { errorMessage } from '../../lib/api';
import { applyServerErrors } from '../../lib/serverErrors';
import {
  useMakeCurrent,
  useNamedItems,
  useSavePeriod,
  useSaveSchoolYear,
  useSchoolYears,
} from './api';
import { FormActions } from './FormActions';
import { NamedItemsCard } from './NamedItemsCard';
import { RemoveButton } from './RemoveButton';

export function SchoolYearsPage() {
  const years = useSchoolYears();
  const levels = useNamedItems('school-levels');
  const [adding, setAdding] = useState(false);
  const error = years.error ?? levels.error;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">School years</h1>
        <Button onClick={() => setAdding(true)}>New school year</Button>
      </div>
      {adding && (
        <Card title="New school year">
          <YearForm onDone={() => setAdding(false)} />
        </Card>
      )}
      <NamedItemsCard
        path="school-levels"
        title="School levels"
        addLabel="New level"
        empty="No levels yet. Add one for each part of the school with its own calendar, such as Primary or High school."
      />
      {error && <Alert>{errorMessage(error)}</Alert>}
      {years.isPending || levels.isPending ? (
        <Spinner />
      ) : years.data?.length === 0 ? (
        <p className="text-sm text-slate-500">No school years yet.</p>
      ) : (
        years.data?.map((y) => <YearCard key={y.id} year={y} levels={levels.data ?? []} />)
      )}
    </div>
  );
}

function YearCard({ year, levels }: { year: SchoolYear; levels: SchoolLevel[] }) {
  const [editing, setEditing] = useState(false);
  /** The period being edited, or 'new'. */
  const [editingPeriod, setEditingPeriod] = useState<string | null>(null);
  const makeCurrent = useMakeCurrent(year.id);
  const closePeriod = () => setEditingPeriod(null);

  return (
    <Card
      title={year.name}
      actions={
        <>
          {!year.isCurrent && (
            <Button
              variant="secondary"
              disabled={makeCurrent.isPending}
              onClick={() => {
                if (
                  window.confirm(
                    `Make ${year.name} the current year? Teachers, students and parents will see its classes instead.`,
                  )
                )
                  makeCurrent.mutate();
              }}
            >
              Make current
            </Button>
          )}
          <Button variant="ghost" onClick={() => setEditing(true)}>
            Edit
          </Button>
          <RemoveButton
            path={`/school-years/${year.id}`}
            name={year.name}
            confirm={`Delete ${year.name} and its periods?`}
          />
        </>
      }
    >
      {makeCurrent.error && <Alert>{errorMessage(makeCurrent.error)}</Alert>}
      {editing ? (
        <YearForm year={year} onDone={() => setEditing(false)} />
      ) : (
        <p className="flex items-center gap-2 text-sm text-slate-600">
          {year.startsOn} to {year.endsOn}
          {year.isCurrent && <Badge color="green">Current</Badge>}
        </p>
      )}

      {levels
        .filter((l) => year.periods.some((p) => p.levelId === l.id))
        .map((level) => (
          <section key={level.id} className="mt-4">
            <h3 className="text-xs font-medium uppercase text-slate-500">{level.name}</h3>
            <ul className="divide-y divide-slate-100">
              {year.periods
                .filter((p) => p.levelId === level.id)
                .map((p) =>
                  editingPeriod === p.id ? (
                    <li key={p.id} className="py-2">
                      <PeriodForm
                        yearId={year.id}
                        period={p}
                        levels={levels}
                        onDone={closePeriod}
                      />
                    </li>
                  ) : (
                    <li key={p.id} className="flex items-center justify-between py-1 text-sm">
                      <span>
                        {p.name}{' '}
                        <span className="text-slate-500">
                          {p.startsOn} to {p.endsOn}
                        </span>
                      </span>
                      <div className="flex items-center gap-1">
                        <Button
                          variant="ghost"
                          aria-label={`Edit ${p.name}`}
                          onClick={() => setEditingPeriod(p.id)}
                        >
                          Edit
                        </Button>
                        <RemoveButton
                          path={`/school-years/${year.id}/periods/${p.id}`}
                          name={p.name}
                          confirm={`Delete ${p.name}?`}
                        />
                      </div>
                    </li>
                  ),
                )}
            </ul>
          </section>
        ))}

      <div className="mt-4 border-t border-slate-200 pt-4">
        {editingPeriod === 'new' ? (
          <PeriodForm yearId={year.id} levels={levels} onDone={closePeriod} />
        ) : levels.length === 0 ? (
          <p className="text-sm text-slate-500">Add a school level before adding periods.</p>
        ) : (
          <Button variant="secondary" onClick={() => setEditingPeriod('new')}>
            Add period
          </Button>
        )}
      </div>
    </Card>
  );
}

function YearForm({ year, onDone }: { year?: SchoolYear; onDone: () => void }) {
  const save = useSaveSchoolYear(year?.id);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<SchoolYearInput>({
    resolver: zodResolver(schoolYearSchema),
    defaultValues: {
      name: year?.name ?? '',
      startsOn: year?.startsOn ?? '',
      endsOn: year?.endsOn ?? '',
    },
  });
  const onSubmit = handleSubmit(async (values) => {
    try {
      await save.mutateAsync(values);
      onDone();
    } catch (err) {
      applyServerErrors(err, setError);
    }
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {errors.root && <Alert>{errors.root.message}</Alert>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Name" error={errors.name?.message}>
          {(p) => <Input {...p} placeholder="2026–27" {...register('name')} />}
        </Field>
        <Field label="First day" error={errors.startsOn?.message}>
          {(p) => <Input {...p} type="date" {...register('startsOn')} />}
        </Field>
        <Field label="Last day" error={errors.endsOn?.message}>
          {(p) => <Input {...p} type="date" {...register('endsOn')} />}
        </Field>
      </div>
      <FormActions isSubmitting={isSubmitting} onCancel={onDone} />
    </form>
  );
}

function PeriodForm({
  yearId,
  period,
  levels,
  onDone,
}: {
  yearId: string;
  period?: Period;
  levels: SchoolLevel[];
  onDone: () => void;
}) {
  const save = useSavePeriod(yearId, period?.id);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<PeriodInput>({
    resolver: zodResolver(periodSchema),
    defaultValues: {
      name: period?.name ?? '',
      levelId: period?.levelId ?? levels[0]?.id ?? '',
      startsOn: period?.startsOn ?? '',
      endsOn: period?.endsOn ?? '',
    },
  });
  const onSubmit = handleSubmit(async (values) => {
    try {
      await save.mutateAsync(values);
      onDone();
    } catch (err) {
      applyServerErrors(err, setError);
    }
  });
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {errors.root && <Alert>{errors.root.message}</Alert>}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Period name" error={errors.name?.message}>
          {(p) => <Input {...p} placeholder="Semester 1" {...register('name')} />}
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
        <Field label="First day" error={errors.startsOn?.message}>
          {(p) => <Input {...p} type="date" {...register('startsOn')} />}
        </Field>
        <Field label="Last day" error={errors.endsOn?.message}>
          {(p) => <Input {...p} type="date" {...register('endsOn')} />}
        </Field>
      </div>
      <FormActions isSubmitting={isSubmitting} onCancel={onDone} />
    </form>
  );
}
