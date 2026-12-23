import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { AuthResponse, ChangePasswordInput, LoginInput, UserSummary } from '@sis/shared';
import { api, ApiRequestError } from '../../lib/api';
import {
  getSession,
  onSessionChange,
  refreshSession,
  setSession,
  withSessionLock,
} from '../../lib/session';

export interface AuthContextValue {
  user: UserSummary | null;
  status: 'loading' | 'authenticated' | 'anonymous';
  login(input: LoginInput): Promise<UserSummary>;
  /** Rejects, leaving the user signed in, if the server could not end the session. */
  logout(): Promise<void>;
  changePassword(input: ChangePasswordInput): Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<UserSummary | null>(() => getSession()?.user ?? null);
  const [restoring, setRestoring] = useState(true);
  const userId = useRef(user?.id);

  useEffect(
    // Follows the shared session, including changes made in other tabs.
    () =>
      onSessionChange((session) => {
        // A different user (or nobody) is now signed in: drop the previous user's cached data.
        if (userId.current !== session?.user.id) queryClient.clear();
        userId.current = session?.user.id;
        setUser(session?.user ?? null);
      }),
    [queryClient],
  );

  useEffect(() => {
    // Restore the session from the refresh cookie on page load.
    void refreshSession().finally(() => setRestoring(false));
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status: user ? 'authenticated' : restoring ? 'loading' : 'anonymous',
      async login(input) {
        return withSessionLock(async () => {
          const session = await api<AuthResponse>('/auth/login', { method: 'POST', body: input });
          setSession(session);
          return session.user;
        });
      },
      async logout() {
        // Must succeed first: only the server can remove the refresh cookie, and while it exists
        // a reload would sign the user straight back in.
        await withSessionLock(async () => {
          await api('/auth/logout', { method: 'POST' });
          setSession(null);
        });
      },
      async changePassword(input) {
        const submit = () =>
          withSessionLock(async () => {
            const options = { method: 'POST', body: input } as const;
            // No automatic refresh here, because it would wait for the lock this is holding.
            setSession(await api<AuthResponse>('/auth/change-password', options, false));
          });
        try {
          await submit();
        } catch (err) {
          const expired = err instanceof ApiRequestError && err.status === 401;
          if (!expired || !(await refreshSession())) throw err;
          await submit();
        }
      },
    }),
    [user, restoring],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** The signed-in user; only call below <RequireAuth>. */
export function useCurrentUser(): UserSummary {
  const { user } = useAuth();
  if (!user) throw new Error('No signed-in user');
  return user;
}
