import { useState } from 'react';
import type { Role, UserSummary } from '@sis/shared';
import { Input, Select } from '../../components/ui';
import { useUsers } from './api';
import { fullName, roleLabel } from './display';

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
  const results = useUsers({ role, status: 'ACTIVE', search, pageSize: 20 }, canSearch);
  const options = (results.data?.items ?? []).filter((u) => !excludeIds.includes(u.id));
  const label = roleLabel(role);
  const plural = `${label.toLowerCase()}s`;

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
          <option value="">
            {options.length ? `Choose a ${label.toLowerCase()}` : `No matching ${plural}`}
          </option>
          {options.map((u) => (
            <option key={u.id} value={u.id}>
              {fullName(u)} ({u.email})
            </option>
          ))}
        </Select>
      )}
    </div>
  );
}
