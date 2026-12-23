import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AuthResponse } from '@sis/shared';
import { getSession, setSession } from '../../lib/session';
import { AuthProvider } from './AuthContext';
import { SignOutButton } from './SignOutButton';

const session = { accessToken: 'token', user: { id: 'u1' } } as AuthResponse;
let logoutResponse: () => Promise<Response>;

beforeEach(() => {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string | URL) =>
      String(url).endsWith('/auth/logout')
        ? logoutResponse()
        : Promise.resolve(Response.json(session)),
    ),
  );
  setSession(session);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <AuthProvider>
        <SignOutButton />
      </AuthProvider>
    </QueryClientProvider>,
  );
});

afterEach(() => {
  setSession(null);
  vi.unstubAllGlobals();
});

it.each([
  ['the network fails', () => Promise.reject(new TypeError('Failed to fetch'))],
  ['the server fails', () => Promise.resolve(new Response('{}', { status: 500 }))],
])('says the user is still signed in when %s, and allows a retry', async (_name, failure) => {
  logoutResponse = failure;
  await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(await screen.findByRole('alert')).toHaveTextContent("You're still signed in");
  expect(getSession()).not.toBeNull();

  logoutResponse = () => Promise.resolve(new Response(null, { status: 204 }));
  await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  await waitFor(() => expect(getSession()).toBeNull());
  expect(screen.queryByRole('alert')).toBeNull();
});
