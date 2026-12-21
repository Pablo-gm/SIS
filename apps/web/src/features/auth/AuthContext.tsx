import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import type { AuthResponse, ChangePasswordInput, LoginInput, UserSummary } from '@sis/shared';
import { api, refreshSession, setAccessToken, setUnauthorizedHandler } from '../../lib/api';

export interface AuthContextValue {
  user: UserSummary | null;
  status: 'loading' | 'authenticated' | 'anonymous';
  login(input: LoginInput): Promise<UserSummary>;
  logout(): Promise<void>;
  changePassword(input: ChangePasswordInput): Promise<void>;
}

export const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<UserSummary | null>(null);
  const [status, setStatus] = useState<AuthContextValue['status']>('loading');

  const applySession = useCallback((session: AuthResponse | null) => {
    setAccessToken(session?.accessToken ?? null);
    setUser(session?.user ?? null);
    setStatus(session ? 'authenticated' : 'anonymous');
  }, []);

  useEffect(() => {
    // Restore the session from the refresh cookie on page load.
    void refreshSession().then(applySession);
    setUnauthorizedHandler(() => {
      applySession(null);
      queryClient.clear();
    });
    return () => setUnauthorizedHandler(null);
  }, [applySession, queryClient]);

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      status,
      async login(input) {
        const session = await api<AuthResponse>('/auth/login', { method: 'POST', body: input });
        applySession(session);
        return session.user;
      },
      async logout() {
        await api('/auth/logout', { method: 'POST' }).catch(() => undefined);
        applySession(null);
        queryClient.clear();
      },
      async changePassword(input) {
        applySession(
          await api<AuthResponse>('/auth/change-password', { method: 'POST', body: input }),
        );
      },
    }),
    [user, status, applySession, queryClient],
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
