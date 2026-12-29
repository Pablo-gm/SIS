import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { type GroupInput, groupSchema, type GroupSummary, type SchoolLevel } from '@sis/shared';
import { Alert, Field, Input, Select } from '../../components/ui';
import { applyServerErrors } from '../../lib/serverErrors';
import { FormActions } from './FormActions';

export function GroupForm({
  group,
  levels,
  onSave,
  onCancel,
}: {
  group?: GroupSummary;
  levels: SchoolLevel[];
  onSave: (values: GroupInput) => Promise<void>;
  onCancel: () => void;
}) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<GroupInput>({
    resolver: zodResolver(groupSchema),
    defaultValues: {
      name: group?.name ?? '',
      levelId: group?.level.id ?? levels[0]?.id ?? '',
      gradeLevel: group?.gradeLevel ?? '',
    },
  });
  const onSubmit = handleSubmit((values) =>
    onSave(values).catch((err: unknown) => applyServerErrors(err, setError)),
  );
  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {errors.root && <Alert>{errors.root.message}</Alert>}
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Name" error={errors.name?.message}>
          {(p) => <Input {...p} placeholder="6-A" {...register('name')} />}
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
        <Field label="Grade level" error={errors.gradeLevel?.message}>
          {(p) => <Input {...p} placeholder="6" {...register('gradeLevel')} />}
        </Field>
      </div>
      <FormActions isSubmitting={isSubmitting} onCancel={onCancel} />
    </form>
  );
}
