import type { AuthResponse } from '@sis/shared';

/**
 * The signed-in session, shared by every tab of the app.
 *
 * The access token lives only in memory and the refresh token in an httpOnly cookie that all
 * tabs share. Tabs keep each other in sync over a BroadcastChannel (sign in, sign out, new
 * tokens), and take turns refreshing through a Web Lock, so only one refresh is in flight at a
 * time and the others reuse its result.
 */
export type Session = AuthResponse;
type Listener = (session: Session | null) => void;
type Message = { type: 'session'; session: Session | null };

const CHANNEL = 'sis-auth';
const SESSION_LOCK = 'sis-auth-refresh';
const REFRESH_TIMEOUT_MS = 15_000;

let current: Session | null = null;
/** Goes up on every change, so a tab waiting for the lock can tell another tab refreshed. */
let version = 0;
let refreshing: Promise<Session | null> | null = null;
const listeners = new Set<Listener>();

const channel = typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel(CHANNEL);
channel?.addEventListener('message', (event: MessageEvent<Message>) => {
  if (event.data?.type === 'session') apply(event.data.session);
});

function apply(session: Session | null) {
  current = session;
  version++;
  for (const listener of listeners) listener(session);
}

export function getSession(): Session | null {
  return current;
}

/** Sets the session in this tab and tells the other tabs. */
export function setSession(session: Session | null) {
  apply(session);
  channel?.postMessage({ type: 'session', session } satisfies Message);
}

export function onSessionChange(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Exchanges the refresh cookie for a new access token. Returns null when there is no session.
 * Concurrent calls in a tab share one request; across tabs they queue on a lock.
 */
export function refreshSession(): Promise<Session | null> {
  refreshing ??= (async () => {
    const startVersion = version;
    const run = async () => {
      // Another tab refreshed (or signed in or out) while we waited for the lock: use its result.
      if (version !== startVersion) return current;
      return doRefresh();
    };
    return navigator.locks ? navigator.locks.request(SESSION_LOCK, run) : run();
  })().finally(() => {
    refreshing = null;
  });
  return refreshing;
}

/**
 * Runs a request that starts or ends a session once no refresh is in flight in any tab, so a late
 * refresh response can't overwrite its cookie. `fn` must not call refreshSession: it would wait
 * for the lock that `fn` is holding.
 */
export async function withSessionLock<T>(fn: () => Promise<T>): Promise<T> {
  if (navigator.locks) return navigator.locks.request(SESSION_LOCK, fn);
  await refreshing;
  return fn();
}

async function doRefresh(): Promise<Session | null> {
  const startVersion = version;
  let res: Response;
  let session: Session | null;
  try {
    res = await fetch('/api/auth/refresh', {
      method: 'POST',
      credentials: 'same-origin',
      // Sign-in and sign-out wait for this, so it must not hang.
      signal: AbortSignal.timeout(REFRESH_TIMEOUT_MS),
    });
    session = res.ok ? ((await res.json()) as Session) : null;
  } catch {
    return null; // Offline or server down: keep the session we have, don't sign other tabs out.
  }
  // Someone signed in or out in the meantime: that is newer than this answer.
  if (version !== startVersion) return current;
  if (session) {
    setSession(session);
    return session;
  }
  if (res.status === 401) setSession(null); // The session really is over, in every tab.
  return null;
}
