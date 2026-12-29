import { useState } from 'react';
import type { Role, UserSummary } from '@sis/shared';
import { Input, Select } from '../../components/ui';
import { useUsers } from './api';
import { fullName, roleLabel } from './display';

/** The most the API returns at once. */
const MAX_RESULTS = 100;

/** Finds an active user of one role by name or email. */
export function UserPicker({
  role,
  excludeIds,
  value,
  onChange,
}: {
  role: Role;
  excludeIds: string[];
  value: UserSummary | null;
  onChange: (user: UserSummary | null) => void;
}) {
  const [text, setText] = useState('');
  const search = text.trim();
  const canSearch = search.length >= 2;
  const results = useUsers({ role, status: 'ACTIVE', search, pageSize: MAX_RESULTS }, canSearch);
  const options = (results.data?.items ?? []).filter((u) => !excludeIds.includes(u.id));
  // Excluded people take up places in the results, so whoever is wanted may be among the rest.
  const hasMore = !!results.data && results.data.total > results.data.items.length;
  const label = roleLabel(role);
  const plural = `${label.toLowerCase()}s`;
  const prompt = () => {
    if (options.length) return `Choose a ${label.toLowerCase()}`;
    if (results.isPending) return 'Searching…';
    if (results.error) return 'Search failed';
    return results.data.total ? `All ${plural} found are already added` : `No matching ${plural}`;
  };

  return (
    <div className="space-y-3">
      <Input
        placeholder={`Search ${plural} by name or email (2+ characters)`}
        aria-label={`Search ${plural}`}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          onChange(null);
        }}
      />
      {canSearch && (
        <Select
          aria-label={label}
          value={value?.id ?? ''}
          onChange={(e) => onChange(options.find((u) => u.id === e.target.value) ?? null)}
        >
          <option value="">{prompt()}</option>
          {options.map((u) => (
            <option key={u.id} value={u.id}>
              {fullName(u)} ({u.email})
            </option>
          ))}
        </Select>
      )}
      {canSearch && hasMore && (
        <p className="text-xs text-slate-500">
          More {plural} match than can be shown. Type more of the name or email.
        </p>
      )}
    </div>
  );
}
