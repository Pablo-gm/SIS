import { useState } from 'react';
import { Alert, Button, Modal } from '../../components/ui';

export function TemporaryPasswordModal({
  email,
  password,
  onClose,
  closeLabel = 'Done',
}: {
  email: string;
  password: string;
  onClose: () => void;
  closeLabel?: string;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await navigator.clipboard.writeText(password);
    setCopied(true);
  };
  return (
    <Modal title="Temporary password" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-sm text-slate-600">
          Share this password with <strong>{email}</strong>. They'll be asked to choose a new one
          when they first sign in.
        </p>
        <div className="flex items-center gap-2">
          <code className="flex-1 rounded-md bg-slate-100 px-3 py-2 font-mono text-base tracking-wider">
            {password}
          </code>
          <Button variant="secondary" onClick={() => void copy()}>
            {copied ? 'Copied' : 'Copy'}
          </Button>
        </div>
        <Alert tone="info">This password won't be shown again.</Alert>
        <div className="flex justify-end">
          <Button onClick={onClose}>{closeLabel}</Button>
        </div>
      </div>
    </Modal>
  );
}
