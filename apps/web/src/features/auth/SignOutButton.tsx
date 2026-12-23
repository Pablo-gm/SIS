import { useState } from 'react';
import { Button } from '../../components/ui';
import { useAuth } from './AuthContext';

export function SignOutButton() {
  const { logout } = useAuth();
  const [state, setState] = useState<'idle' | 'pending' | 'failed'>('idle');

  const signOut = async () => {
    setState('pending');
    try {
      await logout();
      setState('idle');
    } catch {
      setState('failed');
    }
  };

  return (
    <div className="flex flex-col items-end gap-1">
      <Button variant="secondary" disabled={state === 'pending'} onClick={() => void signOut()}>
        Sign out
      </Button>
      {state === 'failed' && (
        <p role="alert" className="text-xs text-red-600">
          You're still signed in. Check your connection and try again.
        </p>
      )}
    </div>
  );
}
