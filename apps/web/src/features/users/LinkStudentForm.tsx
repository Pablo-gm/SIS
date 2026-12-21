import { useState } from 'react';
import { RELATIONSHIPS, type Relationship } from '@sis/shared';
import { Alert, Button, Input, Select } from '../../components/ui';
import { errorMessage } from '../../lib/api';
import { useLinkStudent, useUsers } from './api';
import { fullName } from './display';

const relationshipLabel = (r: Relationship) => r.charAt(0) + r.slice(1).toLowerCase();

export function LinkStudentForm({
  parentId,
  linkedIds,
}: {
  parentId: string;
  linkedIds: string[];
}) {
  const [search, setSearch] = useState('');
  const [studentId, setStudentId] = useState('');
  const [relationship, setRelationship] = useState<Relationship>('GUARDIAN');
  const link = useLinkStudent(parentId);
  const results = useUsers(
    { role: 'STUDENT', status: 'ACTIVE', search: search.trim(), pageSize: 10 },
    search.trim().length >= 2,
  );
  const options = (results.data?.items ?? []).filter((s) => !linkedIds.includes(s.id));

  const submit = async () => {
    await link.mutateAsync({ studentId, relationship });
    setSearch('');
    setStudentId('');
  };

  return (
    <div className="space-y-3 border-t border-slate-200 pt-4">
      <h3 className="text-sm font-medium">Link a student</h3>
      {link.error && <Alert>{errorMessage(link.error)}</Alert>}
      <Input
        placeholder="Search students by name or email (2+ characters)"
        aria-label="Search students"
        value={search}
        onChange={(e) => {
          setSearch(e.target.value);
          setStudentId('');
        }}
      />
      {search.trim().length >= 2 && (
        <div className="grid gap-3 sm:grid-cols-[1fr_auto_auto]">
          <Select
            aria-label="Student"
            value={studentId}
            onChange={(e) => setStudentId(e.target.value)}
          >
            <option value="">{options.length ? 'Choose a student' : 'No matching students'}</option>
            {options.map((s) => (
              <option key={s.id} value={s.id}>
                {fullName(s)} ({s.email})
              </option>
            ))}
          </Select>
          <Select
            aria-label="Relationship"
            value={relationship}
            onChange={(e) => setRelationship(e.target.value as Relationship)}
          >
            {RELATIONSHIPS.map((r) => (
              <option key={r} value={r}>
                {relationshipLabel(r)}
              </option>
            ))}
          </Select>
          <Button disabled={!studentId || link.isPending} onClick={() => void submit()}>
            Link
          </Button>
        </div>
      )}
    </div>
  );
}

export { relationshipLabel };
