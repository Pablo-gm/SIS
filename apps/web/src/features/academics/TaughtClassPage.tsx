import { Link, useParams } from 'react-router';
import { classLabel } from '@sis/shared';
import { Alert, Card, Spinner } from '../../components/ui';
import { errorMessage } from '../../lib/api';
import { fullName } from '../users/display';
import { useTaughtClass } from './api';

export function TaughtClassPage() {
  const { id = '' } = useParams();
  const { data, isPending, error } = useTaughtClass(id);

  if (isPending) return <Spinner />;
  if (error) return <Alert>{errorMessage(error)}</Alert>;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/my-classes" className="text-sm text-slate-600 hover:underline">
        ← Back to my classes
      </Link>
      <div>
        <h1 className="text-2xl font-semibold">{classLabel(data)}</h1>
        <p className="text-sm text-slate-600">
          {data.level.name} · {data.teachers.map(fullName).join(', ')}
        </p>
      </div>
      <Card title={`Students (${data.students.length})`}>
        {data.students.length === 0 ? (
          <p className="text-sm text-slate-500">No students yet.</p>
        ) : (
          <table className="min-w-full text-left text-sm">
            <thead className="border-b border-slate-200 text-xs uppercase text-slate-500">
              <tr>
                <th className="py-2 pr-4 font-medium">Name</th>
                <th className="py-2 pr-4 font-medium">Student number</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {data.students.map((s) => (
                <tr key={s.id}>
                  <td className="py-2 pr-4 font-medium">{fullName(s)}</td>
                  <td className="py-2 pr-4 text-slate-600">{s.studentNumber}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
    </div>
  );
}
