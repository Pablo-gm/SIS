import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { UserPicker } from './UserPicker';

const ana = { id: 'ana', firstName: 'Ana', lastName: 'Garcia', email: 'ana@test.local' };

async function search(items: object[], total: number, excludeIds: string[]) {
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve(new Response(JSON.stringify({ items, total })))),
  );
  render(
    <QueryClientProvider client={new QueryClient()}>
      <UserPicker role="STUDENT" excludeIds={excludeIds} value={null} onChange={vi.fn()} />
    </QueryClientProvider>,
  );
  await userEvent.type(screen.getByLabelText('Search students'), 'garcia');
}

afterEach(() => vi.unstubAllGlobals());

it('says when there are more matches than it can show, instead of none', async () => {
  await search([ana], 101, ['ana']);
  expect(await screen.findByText(/More students match than can be shown/)).toBeInTheDocument();
  expect(screen.queryByText('No matching students')).toBeNull();
});

it('tells no matches apart from matches that are already added', async () => {
  await search([ana], 1, ['ana']);
  expect(
    await screen.findByRole('option', { name: 'All students found are already added' }),
  ).toBeInTheDocument();
  expect(screen.queryByText(/More students match/)).toBeNull();
});

it('says when nobody matches', async () => {
  await search([], 0, []);
  expect(await screen.findByRole('option', { name: 'No matching students' })).toBeInTheDocument();
});
