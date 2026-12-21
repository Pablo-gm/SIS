import { NavLink, Outlet } from 'react-router';
import { USER_ADMIN_ROLES } from '@sis/shared';
import { useAuth, useCurrentUser } from '../features/auth/AuthContext';
import { fullName, roleLabel } from '../features/users/display';
import { Button } from './ui';

export function AppShell() {
  const user = useCurrentUser();
  const { logout } = useAuth();
  const nav = [
    { to: '/', label: 'Home', end: true, show: true },
    { to: '/users', label: 'Users', end: false, show: USER_ADMIN_ROLES.includes(user.role) },
  ].filter((n) => n.show);

  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-6">
            <span className="text-lg font-semibold text-indigo-700">SIS</span>
            <nav className="flex gap-1">
              {nav.map((n) => (
                <NavLink
                  key={n.to}
                  to={n.to}
                  end={n.end}
                  className={({ isActive }) =>
                    `rounded-md px-3 py-1.5 text-sm font-medium ${isActive ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}`
                  }
                >
                  {n.label}
                </NavLink>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right text-sm">
              <div className="font-medium">{fullName(user)}</div>
              <div className="text-xs text-slate-500">{roleLabel(user.role)}</div>
            </div>
            <NavLink to="/change-password" className="text-sm text-slate-600 hover:underline">
              Password
            </NavLink>
            <Button variant="secondary" onClick={() => void logout()}>
              Sign out
            </Button>
          </div>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
