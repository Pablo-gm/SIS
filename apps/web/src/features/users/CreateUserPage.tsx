import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { type Resolver, useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router';
import { type CreateUserInput, createUserSchema, manageableRoles } from '@sis/shared';
import { Alert, Button, Card, Field, Select } from '../../components/ui';
import { useCurrentUser } from '../auth/AuthContext';
import { useCreateUser } from './api';
import { roleLabel } from './display';
import { applyServerErrors } from '../../lib/serverErrors';
import { TemporaryPasswordModal } from './TemporaryPasswordModal';
import { BasicFields, ProfileFields, type UserFormValues } from './UserFields';

export function CreateUserPage() {
  const actor = useCurrentUser();
  const roles = manageableRoles(actor.role);
  const navigate = useNavigate();
  const createUser = useCreateUser();
  const [created, setCreated] = useState<{ id: string; email: string; password: string } | null>(
    null,
  );

  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<UserFormValues>({
    // The schema is a union keyed on role; the form uses one flat shape for all roles.
    resolver: zodResolver(createUserSchema) as unknown as Resolver<UserFormValues>,
    defaultValues: { role: roles[0], firstName: '', lastName: '', email: '' },
    // Drops the profile fields of a role that is no longer selected.
    shouldUnregister: true,
  });
  const role = watch('role');

  const onSubmit = handleSubmit(async (values) => {
    try {
      const res = await createUser.mutateAsync(values as CreateUserInput);
      setCreated({ id: res.user.id, email: res.user.email, password: res.temporaryPassword });
    } catch (err) {
      applyServerErrors(err, setError);
    }
  });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-semibold">New user</h1>
        <Link to="/users" className="text-sm text-slate-600 hover:underline">
          Back to users
        </Link>
      </div>
      <Card>
        <form onSubmit={onSubmit} className="space-y-4" noValidate>
          {errors.root && <Alert>{errors.root.message}</Alert>}
          <Field label="Role" error={errors.role?.message}>
            {(p) => (
              <Select {...p} {...register('role')}>
                {roles.map((r) => (
                  <option key={r} value={r}>
                    {roleLabel(r)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <BasicFields register={register} errors={errors} />
          <ProfileFields role={role} register={register} errors={errors} />
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => navigate('/users')}>
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Creating…' : 'Create user'}
            </Button>
          </div>
        </form>
      </Card>
      {created && (
        <TemporaryPasswordModal
          email={created.email}
          password={created.password}
          closeLabel="View user"
          onClose={() => navigate(`/users/${created.id}`)}
        />
      )}
    </div>
  );
}
