import type { ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';
import type { Role } from '@sis/shared';
import { Spinner } from '../../components/ui';
import { useAuth } from './AuthContext';

/** Requires a session; sends users with a temporary password to change it first. */
export function RequireAuth({ allowPendingPassword = false }: { allowPendingPassword?: boolean }) {
  const { user, status } = useAuth();
  const location = useLocation();
  if (status === 'loading') return <Spinner />;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (user.mustChangePassword && !allowPendingPassword) {
    return <Navigate to="/change-password" replace />;
  }
  return <Outlet />;
}

export function RequireRole({ roles, children }: { roles: readonly Role[]; children?: ReactNode }) {
  const { user } = useAuth();
  if (!user || !roles.includes(user.role)) return <Navigate to="/" replace />;
  return children ?? <Outlet />;
}
