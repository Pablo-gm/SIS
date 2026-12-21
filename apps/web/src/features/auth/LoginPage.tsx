import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { type LoginInput, loginSchema } from '@sis/shared';
import { Alert, Button, Field, Input } from '../../components/ui';
import { errorMessage } from '../../lib/api';
import { useAuth } from './AuthContext';

export function LoginPage() {
  const { login, user } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? '/';
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema) });

  if (user) return <Navigate to={from} replace />;

  const onSubmit = handleSubmit(async (values) => {
    try {
      const u = await login(values);
      navigate(u.mustChangePassword ? '/change-password' : from, { replace: true });
    } catch (err) {
      setError('root', { message: errorMessage(err) });
    }
  });

  return (
    <AuthLayout title="Sign in to SIS">
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {errors.root && <Alert>{errors.root.message}</Alert>}
        <Field label="Email" error={errors.email?.message}>
          {(p) => <Input {...p} type="email" autoComplete="username" {...register('email')} />}
        </Field>
        <Field label="Password" error={errors.password?.message}>
          {(p) => (
            <Input
              {...p}
              type="password"
              autoComplete="current-password"
              {...register('password')}
            />
          )}
        </Field>
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </AuthLayout>
  );
}

export function AuthLayout({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-sm rounded-lg bg-white p-8 shadow-sm ring-1 ring-slate-200">
        <h1 className="mb-6 text-xl font-semibold">{title}</h1>
        {children}
      </div>
    </div>
  );
}
