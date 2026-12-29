import { useState } from 'react';
import type { UserSummary } from '@sis/shared';
import { Alert, Button } from '../../components/ui';
import { errorMessage } from '../../lib/api';
import { fullName } from '../users/display';
import { UserPicker } from '../users/UserPicker';

/** Collects one or more people, then adds them all at once. */
export function AddPeople({
  role,
  excludeIds,
  onAdd,
}: {
  role: 'TEACHER' | 'STUDENT';
  excludeIds: string[];
  /** Resolves to false if nothing was added and the choice should be kept. */
  onAdd: (userIds: string[]) => Promise<boolean>;
}) {
  const [picked, setPicked] = useState<UserSummary[]>([]);
  /** Changing the key gives an empty picker. */
  const [pickerKey, setPickerKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const noun = role === 'TEACHER' ? 'teacher' : 'student';

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      if (await onAdd(picked.map((u) => u.id))) {
        setPicked([]);
        setPickerKey((k) => k + 1);
      }
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-3 border-t border-slate-200 pt-4">
      <h3 className="text-sm font-medium">Add {noun}s</h3>
      {error !== null && <Alert>{errorMessage(error)}</Alert>}
      <UserPicker
        key={pickerKey}
        role={role}
        excludeIds={[...excludeIds, ...picked.map((u) => u.id)]}
        value={null}
        onChange={(u) => u && setPicked((list) => [...list, u])}
      />
      {picked.length > 0 && (
        <>
          <ul className="flex flex-wrap gap-2">
            {picked.map((u) => (
              <li key={u.id}>
                <Button
                  variant="secondary"
                  aria-label={`Don't add ${fullName(u)}`}
                  onClick={() => setPicked((list) => list.filter((x) => x.id !== u.id))}
                >
                  {fullName(u)} ×
                </Button>
              </li>
            ))}
          </ul>
          <Button disabled={saving || picked.length > 100} onClick={() => void submit()}>
            {`Add ${picked.length} ${noun}${picked.length === 1 ? '' : 's'}`}
          </Button>
        </>
      )}
    </div>
  );
}
