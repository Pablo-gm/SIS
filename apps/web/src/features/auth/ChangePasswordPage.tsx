import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { changePasswordSchema } from '@sis/shared';
import { Alert, Button, Field, Input } from '../../components/ui';
import { errorMessage } from '../../lib/api';
import { useAuth, useCurrentUser } from './AuthContext';
import { AuthLayout } from './LoginPage';

const formSchema = changePasswordSchema
  .and(z.object({ confirmPassword: z.string() }))
  .refine((v) => v.newPassword === v.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });
type FormValues = z.infer<typeof formSchema>;

export function ChangePasswordPage() {
  const { changePassword, logout } = useAuth();
  const user = useCurrentUser();
  const navigate = useNavigate();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(formSchema) });

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    try {
      await changePassword({ currentPassword, newPassword });
      navigate('/', { replace: true });
    } catch (err) {
      setError('root', { message: errorMessage(err) });
    }
  });

  return (
    <AuthLayout title="Change your password">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {user.mustChangePassword && (
          <Alert tone="info">
            You're using a temporary password. Choose a new one to continue.
          </Alert>
        )}
        {errors.root && <Alert>{errors.root.message}</Alert>}
        <Field label="Current password" error={errors.currentPassword?.message}>
          {(p) => (
            <Input
              {...p}
              type="password"
              autoComplete="current-password"
              {...register('currentPassword')}
            />
          )}
        </Field>
        <Field
          label="New password"
          error={errors.newPassword?.message}
          hint="At least 10 characters, with upper and lowercase letters and a number."
        >
          {(p) => (
            <Input
              {...p}
              type="password"
              autoComplete="new-password"
              {...register('newPassword')}
            />
          )}
        </Field>
        <Field label="Confirm new password" error={errors.confirmPassword?.message}>
          {(p) => (
            <Input
              {...p}
              type="password"
              autoComplete="new-password"
              {...register('confirmPassword')}
            />
          )}
        </Field>
        <div className="flex gap-2">
          <Button type="submit" className="flex-1" disabled={isSubmitting}>
            {isSubmitting ? 'Saving…' : 'Change password'}
          </Button>
          {user.mustChangePassword ? (
            <Button variant="secondary" onClick={() => void logout()}>
              Sign out
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => navigate(-1)}>
              Cancel
            </Button>
          )}
        </div>
      </form>
    </AuthLayout>
  );
}
