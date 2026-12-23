import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { expect, it, vi } from 'vitest';
import type { UserDetail } from '@sis/shared';
import { AuthContext } from '../auth/AuthContext';
import { userKeys } from './api';
import { UserDetailPage } from './UserDetailPage';

const user = (id: string, overrides: Partial<UserDetail>): UserDetail => ({
  id,
  email: `${id}@test.local`,
  firstName: id,
  lastName: 'Test',
  role: 'ADMIN',
  status: 'ACTIVE',
  mustChangePassword: false,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  teacher: null,
  parent: null,
  student: null,
  children: [],
  guardians: [],
  ...overrides,
});

it('closes the edit form when moving on to a linked user', async () => {
  const child = user('child', {
    role: 'STUDENT',
    student: { studentNumber: 'S-1', dateOfBirth: '2013-05-20', gradeLevel: '6' },
  });
  const parent = user('parent', {
    role: 'PARENT',
    parent: { phone: null },
    children: [{ ...child, relationship: 'MOTHER' }],
  });
  // Both are cached, so the page goes from one to the other without a loading state.
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(userKeys.detail('parent'), parent);
  client.setQueryData(userKeys.detail('child'), child);

  render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={['/users/parent']}>
        <AuthContext.Provider
          value={{
            status: 'authenticated',
            user: user('admin', {}),
            login: vi.fn(),
            logout: vi.fn(),
            changePassword: vi.fn(),
          }}
        >
          <Routes>
            <Route path="/users/:id" element={<UserDetailPage />} />
          </Routes>
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>,
  );

  await userEvent.click(screen.getByRole('button', { name: 'Edit' }));
  expect(screen.getByLabelText('Email')).toHaveValue('parent@test.local');
  await userEvent.click(screen.getByRole('link', { name: 'child Test' }));
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('child Test');
  expect(screen.queryByLabelText('Email')).toBeNull();
});
