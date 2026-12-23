import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Session } from './session';

const session = (id: string, token = `token-${id}`): Session => ({
  accessToken: token,
  user: {
    id,
    email: `${id}@test.local`,
    firstName: 'Test',
    lastName: id,
    role: 'ADMIN',
    status: 'ACTIVE',
    mustChangePassword: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  },
});

const json = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

// The module keeps state, so each test gets a fresh copy.
async function loadSession() {
  vi.resetModules();
  return import('./session');
}

/** Stands in for another browser tab on the same channel. */
let otherTab: BroadcastChannel;
const received: unknown[] = [];

beforeEach(() => {
  otherTab = new BroadcastChannel('sis-auth');
  received.length = 0;
  otherTab.onmessage = (e) => received.push(e.data);
});

afterEach(() => {
  otherTab.close();
  vi.unstubAllGlobals();
});

const tick = () => new Promise((r) => setTimeout(r, 20));

describe('session', () => {
  it('sends one refresh request for concurrent callers', async () => {
    const fetchMock = vi.fn().mockResolvedValue(json(200, session('a')));
    vi.stubGlobal('fetch', fetchMock);
    const { refreshSession, getSession } = await loadSession();

    const results = await Promise.all([refreshSession(), refreshSession(), refreshSession()]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(results.map((r) => r?.user.id)).toEqual(['a', 'a', 'a']);
    expect(getSession()?.accessToken).toBe('token-a');
  });

  it('shares a refreshed session with other tabs', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(200, session('a'))));
    const { refreshSession } = await loadSession();
    await refreshSession();
    await tick();
    expect(received).toEqual([{ type: 'session', session: session('a') }]);
  });

  it('adopts sign-ins and sign-outs from other tabs', async () => {
    const { getSession, onSessionChange } = await loadSession();
    const seen: (string | undefined)[] = [];
    onSessionChange((s) => seen.push(s?.user.id));

    otherTab.postMessage({ type: 'session', session: session('b') });
    await tick();
    expect(getSession()?.user.id).toBe('b');

    otherTab.postMessage({ type: 'session', session: null });
    await tick();
    expect(getSession()).toBeNull();
    expect(seen).toEqual(['b', undefined]);
  });

  it('signs every tab out when the refresh token is rejected', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(json(401)));
    const { refreshSession, setSession } = await loadSession();
    setSession(session('a'));
    expect(await refreshSession()).toBeNull();
    await tick();
    expect(received.at(-1)).toEqual({ type: 'session', session: null });
  });

  it('keeps the session when the server cannot be reached', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    const { refreshSession, setSession, getSession } = await loadSession();
    setSession(session('a'));
    expect(await refreshSession()).toBeNull();
    expect(getSession()?.user.id).toBe('a');
  });

  it('ignores a refresh answer that arrives after a new sign-in', async () => {
    let answer!: (res: Response) => void;
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise((r) => (answer = r))));
    const { refreshSession, setSession, getSession } = await loadSession();

    const pending = refreshSession();
    setSession(session('new'));
    answer(json(401));
    expect((await pending)?.user.id).toBe('new');
    expect(getSession()?.user.id).toBe('new');
  });

  it('makes sign-ins wait for a refresh in flight', async () => {
    let answer!: (res: Response) => void;
    vi.stubGlobal('fetch', vi.fn().mockReturnValue(new Promise((r) => (answer = r))));
    const { refreshSession, withSessionLock } = await loadSession();

    void refreshSession();
    const signIn = vi.fn().mockResolvedValue('done');
    const pending = withSessionLock(signIn);
    await tick();
    expect(signIn).not.toHaveBeenCalled();
    answer(json(401));
    expect(await pending).toBe('done');
  });

  it('uses the session another tab refreshed while this one waited for the lock', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    // Fake Web Locks: the first request "belongs" to another tab and holds the lock.
    vi.stubGlobal('navigator', {
      locks: {
        request: async (_name: string, cb: () => Promise<unknown>) => {
          await held;
          return cb();
        },
      },
    });
    const { refreshSession } = await loadSession();

    const pending = refreshSession();
    otherTab.postMessage({ type: 'session', session: session('b') });
    await tick();
    release();

    expect((await pending)?.user.id).toBe('b');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
