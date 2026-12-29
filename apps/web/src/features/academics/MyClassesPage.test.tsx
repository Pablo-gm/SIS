import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { expect, it, vi } from 'vitest';
import type { ClassSummary, MyClasses, Role } from '@sis/shared';
import { AuthContext } from '../auth/AuthContext';
import { academicKeys } from './api';
import { MyClassesPage } from './MyClassesPage';

const math: ClassSummary = {
  id: 'math',
  subject: { id: 's', name: 'Math' },
  level: { id: 'l', name: 'Middle' },
  group: { id: 'g', name: '6-A' },
  name: null,
  teachers: [{ id: 't', firstName: 'Tom', lastName: 'Teacher' }],
};
const mine: MyClasses = { schoolYear: { id: 'y', name: '2026-27' }, classes: [], children: [] };

function renderAs(role: Role, data: MyClasses) {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(academicKeys.mine, data);
  render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <AuthContext.Provider
          value={{
            status: 'authenticated',
            user: {
              id: 'me',
              email: 'me@test.local',
              firstName: 'Me',
              lastName: 'Test',
              role,
              status: 'ACTIVE',
              mustChangePassword: false,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
            login: vi.fn(),
            logout: vi.fn(),
            changePassword: vi.fn(),
          }}
        >
          <MyClassesPage />
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

it('links teachers to the roster of each class', () => {
  renderAs('TEACHER', { ...mine, classes: [math] });
  expect(screen.getByRole('link', { name: 'Math · 6-A' })).toHaveAttribute(
    'href',
    '/my-classes/math',
  );
});

it('shows students their classes and teachers, without a roster link', () => {
  renderAs('STUDENT', { ...mine, classes: [math] });
  expect(screen.getByText('Math · 6-A')).toBeInTheDocument();
  expect(screen.getByText('Tom Teacher')).toBeInTheDocument();
  expect(screen.queryByRole('link')).toBeNull();
});

it("shows parents each child's classes", () => {
  const child = (firstName: string) => ({ id: firstName, firstName, lastName: 'Test' });
  renderAs('PARENT', {
    ...mine,
    children: [
      { student: child('Ana'), classes: [math] },
      { student: child('Ben'), classes: [] },
    ],
  });
  expect(screen.getByRole('heading', { name: 'Ana Test' })).toBeInTheDocument();
  expect(screen.getByRole('heading', { name: 'Ben Test' })).toBeInTheDocument();
  expect(screen.getByText('Math · 6-A')).toBeInTheDocument();
  expect(screen.getByText('No classes yet.')).toBeInTheDocument();
});

it('explains when there is no current school year', () => {
  renderAs('STUDENT', { ...mine, schoolYear: null });
  expect(screen.getByText("The school year hasn't been set up yet.")).toBeInTheDocument();
});
