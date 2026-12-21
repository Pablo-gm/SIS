import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { Role } from '@sis/shared';
import { AuthContext, type AuthContextValue } from '../auth/AuthContext';
import { CreateUserPage } from './CreateUserPage';

function renderAs(role: Role) {
  const auth: AuthContextValue = {
    status: 'authenticated',
    user: {
      id: '00000000-0000-4000-8000-000000000001',
      email: 'me@test.local',
      firstName: 'Me',
      lastName: 'Myself',
      role,
      status: 'ACTIVE',
      mustChangePassword: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
    login: vi.fn(),
    logout: vi.fn(),
    changePassword: vi.fn(),
  };
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <AuthContext.Provider value={auth}>
          <CreateUserPage />
        </AuthContext.Provider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const roleOptions = () =>
  within(screen.getByLabelText('Role'))
    .getAllByRole('option')
    .map((o) => o.textContent);

describe('CreateUserPage', () => {
  it('only offers the roles an admin can create', () => {
    renderAs('ADMIN');
    expect(roleOptions()).toEqual(['Teacher', 'Parent', 'Student']);
  });

  it('offers every role to a super admin', () => {
    renderAs('SUPER_ADMIN');
    expect(roleOptions()).toEqual(['Super Admin', 'Admin', 'Teacher', 'Parent', 'Student']);
  });

  it('shows the fields for the selected role', async () => {
    const user = userEvent.setup();
    renderAs('SUPER_ADMIN');
    expect(screen.queryByLabelText('Employee number')).not.toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Role'), 'TEACHER');
    expect(screen.getByLabelText('Employee number')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Role'), 'STUDENT');
    expect(screen.queryByLabelText('Employee number')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Student number')).toBeInTheDocument();
    expect(screen.getByLabelText('Date of birth')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Role'), 'PARENT');
    expect(screen.getByLabelText('Phone (optional)')).toBeInTheDocument();
  });

  it('validates required student fields before submitting', async () => {
    const user = userEvent.setup();
    renderAs('ADMIN');
    await user.selectOptions(screen.getByLabelText('Role'), 'STUDENT');
    await user.type(screen.getByLabelText('First name'), 'Sam');
    await user.type(screen.getByLabelText('Last name'), 'Student');
    await user.type(screen.getByLabelText('Email'), 'sam@test.local');
    await user.click(screen.getByRole('button', { name: 'Create user' }));
    expect(await screen.findAllByText('Required')).not.toHaveLength(0);
  });
});
