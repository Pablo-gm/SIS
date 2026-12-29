import { Alert, Card, Spinner } from '../../components/ui';
import { errorMessage } from '../../lib/api';
import { useCurrentUser } from '../auth/AuthContext';
import { fullName } from '../users/display';
import { useMyClasses } from './api';
import { ClassTable } from './ClassTable';

export function MyClassesPage() {
  const { role } = useCurrentUser();
  const { data, isPending, error } = useMyClasses();

  if (isPending) return <Spinner />;
  if (error) return <Alert>{errorMessage(error)}</Alert>;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">{role === 'PARENT' ? 'Classes' : 'My classes'}</h1>
        {data.schoolYear && <p className="text-sm text-slate-600">{data.schoolYear.name}</p>}
      </div>
      {!data.schoolYear ? (
        <p className="text-sm text-slate-500">The school year hasn't been set up yet.</p>
      ) : role === 'PARENT' ? (
        <>
          {data.children.length === 0 && (
            <p className="text-sm text-slate-500">
              No students are linked to your account. Ask the school to link your children.
            </p>
          )}
          {data.children.map(({ student, classes }) => (
            <Card key={student.id} title={fullName(student)}>
              <ClassTable classes={classes} empty="No classes yet." linkTo={null} />
            </Card>
          ))}
        </>
      ) : (
        <Card>
          <ClassTable
            classes={data.classes}
            empty="You have no classes this school year yet."
            linkTo={role === 'TEACHER' ? '/my-classes' : null}
          />
        </Card>
      )}
    </div>
  );
}
