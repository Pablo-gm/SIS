import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, expect, it, vi } from 'vitest';
import { GroupDetailPage } from './GroupDetailPage';

const level = { id: 'middle', name: 'Middle' };
const group = {
  id: 'b',
  name: '6-B',
  gradeLevel: '6',
  schoolYearId: 'y',
  schoolYear: { id: 'y', name: '2026-27' },
  level,
  studentCount: 0,
  students: [],
};
const ana = { id: 'ana', firstName: 'Ana', lastName: 'Test', email: 'ana@test.local' };

/** Answers the page's requests, and refuses to add a student unless told to move them. */
function mockApi() {
  const added: { move: boolean }[] = [];
  let deleted = false;
  const json = (body: unknown, status = 200) =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));
  vi.stubGlobal(
    'fetch',
    vi.fn((url: URL, init: RequestInit) => {
      if (init.method === 'DELETE') {
        deleted = true;
        return Promise.resolve(new Response(null, { status: 204 }));
      }
      if (init.method === 'POST') {
        const body = JSON.parse(init.body as string) as { move: boolean };
        added.push(body);
        return body.move
          ? json(group)
          : json({ message: 'Already in another group: Ana', code: 'ALREADY_IN_GROUP' }, 409);
      }
      if (url.pathname === '/api/users') return json({ items: [ana], total: 1 });
      if (url.pathname === '/api/groups/b') {
        return deleted ? json({ message: 'Group not found' }, 404) : json(group);
      }
      return json(url.pathname === '/api/school-levels' ? [level] : []);
    }),
  );
  return added;
}

function renderPage() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter initialEntries={['/groups/b']}>
        <Routes>
          <Route path="/groups/:id" element={<GroupDetailPage />} />
          <Route path="/groups" element={<h1>All groups</h1>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

async function pickAna() {
  renderPage();
  await userEvent.type(await screen.findByLabelText('Search students'), 'ana');
  await screen.findByRole('option', { name: /Ana Test/ });
  await userEvent.selectOptions(screen.getByLabelText('Student'), 'ana');
  await userEvent.click(screen.getByRole('button', { name: 'Add 1 student' }));
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

it('moves a student from another group only after asking', async () => {
  const added = mockApi();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
  await pickAna();
  await waitFor(() => expect(added.map((a) => a.move)).toEqual([false, true]));
  expect(confirm).toHaveBeenCalledWith('Already in another group: Ana. Move to 6-B?');
  await waitFor(() => expect(screen.queryByRole('button', { name: 'Add 1 student' })).toBeNull());
  expect(screen.getByLabelText('Search students')).toHaveValue('');
});

it('leaves the student where they are, and still chosen, if the answer is no', async () => {
  const added = mockApi();
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  await pickAna();
  await waitFor(() => expect(confirm).toHaveBeenCalled());
  expect(added.map((a) => a.move)).toEqual([false]);
  expect(await screen.findByRole('button', { name: 'Add 1 student' })).toBeEnabled();
});

it('goes back to the list after deleting the group', async () => {
  mockApi();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
  renderPage();
  await userEvent.click(await screen.findByRole('button', { name: 'Delete 6-B' }));
  expect(await screen.findByRole('heading', { name: 'All groups' })).toBeInTheDocument();
});
