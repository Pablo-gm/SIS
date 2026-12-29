import { Link } from 'react-router';
import { USER_ADMIN_ROLES } from '@sis/shared';
import { Card } from '../components/ui';
import { useCurrentUser } from './auth/AuthContext';
import { roleLabel } from './users/display';

export function HomePage() {
  const user = useCurrentUser();
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Welcome, {user.firstName}</h1>
      <Card>
        <p className="text-sm text-slate-600">
          You're signed in as <strong>{roleLabel(user.role)}</strong>.{' '}
          {USER_ADMIN_ROLES.includes(user.role) ? (
            <>
              Go to{' '}
              <Link to="/users" className="text-indigo-700 hover:underline">
                Users
              </Link>{' '}
              to manage accounts.
            </>
          ) : (
            <>
              Go to{' '}
              <Link to="/my-classes" className="text-indigo-700 hover:underline">
                {user.role === 'PARENT' ? 'Classes' : 'My classes'}
              </Link>{' '}
              to see {user.role === 'PARENT' ? "your children's" : 'your'} classes this school year.
            </>
          )}
        </p>
      </Card>
    </div>
  );
}
