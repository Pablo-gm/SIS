import type { ReactNode } from 'react';
import { Link } from 'react-router';
import type { StudentRef, UserStatus } from '@sis/shared';
import { Badge } from '../../components/ui';
import { fullName } from '../users/display';

/** A student in an admin's list of a group or class. */
export function StudentRow({
  student,
  note,
  children,
}: {
  student: StudentRef & { status: UserStatus };
  note?: string;
  children?: ReactNode;
}) {
  return (
    <li className="flex items-center justify-between py-2">
      <div>
        <Link
          to={`/users/${student.id}`}
          className="text-sm font-medium text-indigo-700 hover:underline"
        >
          {fullName(student)}
        </Link>{' '}
        {student.status === 'DISABLED' && <Badge>Disabled</Badge>}
        <p className="text-xs text-slate-500">
          {student.studentNumber}
          {note && ` · ${note}`}
        </p>
      </div>
      <div className="flex items-center gap-1">{children}</div>
    </li>
  );
}
