import { useState } from 'react';
import { RELATIONSHIPS, type Relationship, type UserSummary } from '@sis/shared';
import { Alert, Button, Select } from '../../components/ui';
import { errorMessage } from '../../lib/api';
import { useLinkStudent } from './api';
import { UserPicker } from './UserPicker';

const relationshipLabel = (r: Relationship) => r.charAt(0) + r.slice(1).toLowerCase();

export function LinkStudentForm({
  parentId,
  linkedIds,
}: {
  parentId: string;
  linkedIds: string[];
}) {
  const [student, setStudent] = useState<UserSummary | null>(null);
  /** Changing the key gives an empty picker. */
  const [pickerKey, setPickerKey] = useState(0);
  const [relationship, setRelationship] = useState<Relationship>('GUARDIAN');
  const link = useLinkStudent(parentId);

  const submit = async (studentId: string) => {
    await link.mutateAsync({ studentId, relationship });
    setStudent(null);
    setPickerKey((k) => k + 1);
  };

  return (
    <div className="space-y-3 border-t border-slate-200 pt-4">
      <h3 className="text-sm font-medium">Link a student</h3>
      {link.error && <Alert>{errorMessage(link.error)}</Alert>}
      <UserPicker
        key={pickerKey}
        role="STUDENT"
        excludeIds={linkedIds}
        value={student}
        onChange={setStudent}
      />
      {student && (
        <div className="grid gap-3 sm:grid-cols-[1fr_auto]">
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
          <Button
            disabled={link.isPending}
            onClick={() => void submit(student.id).catch(() => undefined)}
          >
            Link
          </Button>
        </div>
      )}
    </div>
  );
}

export { relationshipLabel };
