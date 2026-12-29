import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { type NamedItem, type NameInput, nameSchema } from '@sis/shared';
import { Alert, Button, Card, Field, Input, Spinner } from '../../components/ui';
import { errorMessage } from '../../lib/api';
import { applyServerErrors } from '../../lib/serverErrors';
import { type NamedPath, useNamedItems, useSaveNamedItem } from './api';
import { FormActions } from './FormActions';
import { RemoveButton } from './RemoveButton';

/** Lists, adds, renames and deletes things that are only a name. */
export function NamedItemsCard({
  path,
  title,
  addLabel,
  empty,
}: {
  path: NamedPath;
  title: string;
  addLabel: string;
  empty: string;
}) {
  const { data, isPending, error } = useNamedItems(path);
  /** The id being renamed, or 'new'. */
  const [editing, setEditing] = useState<string | null>(null);
  const close = () => setEditing(null);

  return (
    <Card
      title={title}
      actions={
        <Button variant="secondary" onClick={() => setEditing('new')}>
          {addLabel}
        </Button>
      }
    >
      {editing === 'new' && <NameForm path={path} onDone={close} />}
      {error && <Alert>{errorMessage(error)}</Alert>}
      {isPending ? (
        <Spinner />
      ) : (
        <ul className="divide-y divide-slate-100">
          {data?.length === 0 && <li className="text-sm text-slate-500">{empty}</li>}
          {data?.map((item) =>
            editing === item.id ? (
              <li key={item.id} className="py-2">
                <NameForm path={path} item={item} onDone={close} />
              </li>
            ) : (
              <li key={item.id} className="flex items-center justify-between py-1">
                <span className="text-sm">{item.name}</span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    aria-label={`Rename ${item.name}`}
                    onClick={() => setEditing(item.id)}
                  >
                    Rename
                  </Button>
                  <RemoveButton
                    path={`/${path}/${item.id}`}
                    name={item.name}
                    confirm={`Delete ${item.name}?`}
                  />
                </div>
              </li>
            ),
          )}
        </ul>
      )}
    </Card>
  );
}

function NameForm({
  path,
  item,
  onDone,
}: {
  path: NamedPath;
  item?: NamedItem;
  onDone: () => void;
}) {
  const save = useSaveNamedItem(path, item?.id);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<NameInput>({
    resolver: zodResolver(nameSchema),
    defaultValues: { name: item?.name ?? '' },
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
    <form onSubmit={onSubmit} className="space-y-3 pb-3" noValidate>
      {errors.root && <Alert>{errors.root.message}</Alert>}
      <Field label="Name" error={errors.name?.message}>
        {(p) => <Input {...p} autoFocus {...register('name')} />}
      </Field>
      <FormActions isSubmitting={isSubmitting} onCancel={onDone} />
    </form>
  );
}
