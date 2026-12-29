import { Link } from 'react-router';
import { classLabel, type ClassSummary } from '@sis/shared';
import { fullName } from '../users/display';

export function ClassTable({
  classes,
  empty,
  linkTo = '/classes',
}: {
  classes: ClassSummary[];
  empty: string;
  /** Where a class's page is, or null if there is none to open. */
  linkTo?: string | null;
}) {
  if (classes.length === 0) return <p className="text-sm text-slate-500">{empty}</p>;
  return (
    <table className="min-w-full text-left text-sm">
      <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
        <tr>
          <th className="py-2 pr-4 font-medium">Class</th>
          <th className="py-2 pr-4 font-medium">Level</th>
          <th className="py-2 pr-4 font-medium">Teachers</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-slate-100">
        {classes.map((c) => (
          <tr key={c.id} className="hover:bg-slate-50">
            <td className="py-2 pr-4 font-medium">
              {linkTo ? (
                <Link to={`${linkTo}/${c.id}`} className="text-indigo-700 hover:underline">
                  {classLabel(c)}
                </Link>
              ) : (
                classLabel(c)
              )}
            </td>
            <td className="py-2 pr-4 text-slate-600">{c.level.name}</td>
            <td className="py-2 pr-4 text-slate-600">
              {c.teachers.map(fullName).join(', ') || '—'}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
