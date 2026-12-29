import { Alert, Button } from '../../components/ui';
import { errorMessage } from '../../lib/api';
import { useRemove } from './api';

/** Deletes the record at an API path after asking, and shows why if the API refuses. */
export function RemoveButton({
  path,
  confirm,
  label = 'Delete',
  name,
  onRemoved,
}: {
  path: string;
  confirm: string;
  label?: string;
  /** What is being removed, for screen readers. */
  name: string;
  onRemoved?: () => void;
}) {
  const remove = useRemove(path);
  return (
    <>
      {remove.error && <Alert>{errorMessage(remove.error)}</Alert>}
      <Button
        variant="ghost"
        aria-label={`${label} ${name}`}
        disabled={remove.isPending}
        onClick={() => {
          if (window.confirm(confirm)) remove.mutate(undefined, { onSuccess: onRemoved });
        }}
      >
        {label}
      </Button>
    </>
  );
}
