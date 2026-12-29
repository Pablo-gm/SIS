import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { type Resolver, useForm } from 'react-hook-form';
import { Link, useParams } from 'react-router';
import { canManage, type UpdateUserInput, updateUserSchema, type UserDetail } from '@sis/shared';
import { Alert, Badge, Button, Card, Spinner } from '../../components/ui';
import { errorMessage } from '../../lib/api';
import { useCurrentUser } from '../auth/AuthContext';
import { useResetPassword, useSetStatus, useUnlinkStudent, useUpdateUser, useUser } from './api';
import { fullName, roleColor, roleLabel, statusColor } from './display';
import { LinkStudentForm, relationshipLabel } from './LinkStudentForm';
import { applyServerErrors } from '../../lib/serverErrors';
import { TemporaryPasswordModal } from './TemporaryPasswordModal';
import { BasicFields, ProfileFields, type UserFormValues } from './UserFields';

export function UserDetailPage() {
  const { id = '' } = useParams();
  // The key starts afresh for each user, so an open form or a temporary password never carries over.
  return <UserDetailContent key={id} id={id} />;
}

function UserDetailContent({ id }: { id: string }) {
  const actor = useCurrentUser();
  const { data: user, isPending, error } = useUser(id);
  const [editing, setEditing] = useState(false);

  if (isPending) return <Spinner />;
  if (error || !user) return <Alert>{errorMessage(error)}</Alert>;

  const manageable = canManage(actor.role, user.role);
  const isSelf = actor.id === user.id;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <Link to="/users" className="text-sm text-slate-600 hover:underline">
        ← Back to users
      </Link>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{fullName(user)}</h1>
          <div className="mt-1 flex gap-2">
            <Badge color={roleColor(user.role)}>{roleLabel(user.role)}</Badge>
            <Badge color={statusColor(user.status)}>
              {user.status === 'ACTIVE' ? 'Active' : 'Disabled'}
            </Badge>
            {user.mustChangePassword && <Badge color="amber">Pending first login</Badge>}
          </div>
        </div>
        {manageable && !isSelf && <AccountActions user={user} />}
      </div>

      <Card
        title="Details"
        actions={
          manageable && !editing ? (
            <Button variant="secondary" onClick={() => setEditing(true)}>
              Edit
            </Button>
          ) : null
        }
      >
        {editing ? (
          <EditUserForm user={user} onDone={() => setEditing(false)} />
        ) : (
          <UserDetails user={user} />
        )}
      </Card>

      {user.role === 'PARENT' && (
        <Card title="Children">
          <LinkedList
            people={user.children}
            empty="No students linked yet."
            renderAction={
              manageable ? (s) => <UnlinkButton parentId={user.id} studentId={s.id} /> : undefined
            }
          />
          {manageable && canManage(actor.role, 'STUDENT') && (
            <LinkStudentForm parentId={user.id} linkedIds={user.children.map((c) => c.id)} />
          )}
        </Card>
      )}

      {user.role === 'STUDENT' && (
        <Card title="Parents & guardians">
          <LinkedList
            people={user.guardians}
            empty="No parents linked. Link a student from the parent's page."
          />
        </Card>
      )}
    </div>
  );
}

function AccountActions({ user }: { user: UserDetail }) {
  const setStatus = useSetStatus(user.id);
  const reset = useResetPassword(user.id);
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const actionError = setStatus.error ?? reset.error;

  const toggleStatus = () => {
    const disabling = user.status === 'ACTIVE';
    if (
      disabling &&
      !window.confirm(`Disable ${fullName(user)}? They will be signed out immediately.`)
    )
      return;
    setStatus.mutate(disabling ? 'DISABLED' : 'ACTIVE');
  };
  const resetPassword = async () => {
    if (
      !window.confirm(
        `Reset the password for ${fullName(user)}? Their current password will stop working.`,
      )
    )
      return;
    setTempPassword((await reset.mutateAsync()).temporaryPassword);
  };

  return (
    <div className="flex flex-col items-end gap-2">
      <div className="flex gap-2">
        <Button
          variant="secondary"
          disabled={reset.isPending}
          onClick={() => void resetPassword().catch(() => undefined)}
        >
          Reset password
        </Button>
        <Button
          variant={user.status === 'ACTIVE' ? 'danger' : 'primary'}
          disabled={setStatus.isPending}
          onClick={toggleStatus}
        >
          {user.status === 'ACTIVE' ? 'Disable' : 'Enable'}
        </Button>
      </div>
      {actionError && <Alert>{errorMessage(actionError)}</Alert>}
      {tempPassword && (
        <TemporaryPasswordModal
          email={user.email}
          password={tempPassword}
          onClose={() => setTempPassword(null)}
        />
      )}
    </div>
  );
}

function UserDetails({ user }: { user: UserDetail }) {
  const rows: [string, string | null | undefined][] = [
    ['Email', user.email],
    ['Employee number', user.teacher?.employeeNumber],
    ['Department', user.teacher?.department],
    ['Phone', user.parent?.phone],
    ['Student number', user.student?.studentNumber],
    ['Date of birth', user.student?.dateOfBirth],
    ['Grade level', user.student?.gradeLevel],
    ['Created', new Date(user.createdAt).toLocaleString()],
  ];
  const profileKeys = { TEACHER: user.teacher, PARENT: user.parent, STUDENT: user.student };
  return (
    <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
      {rows
        .filter(
          ([label, value]) =>
            value !== undefined ||
            (label === 'Department' && profileKeys.TEACHER) ||
            (label === 'Phone' && profileKeys.PARENT),
        )
        .map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs uppercase text-slate-500">{label}</dt>
            <dd className="text-sm">{value || '—'}</dd>
          </div>
        ))}
    </dl>
  );
}

function EditUserForm({ user, onDone }: { user: UserDetail; onDone: () => void }) {
  const update = useUpdateUser(user.id);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<UserFormValues>({
    resolver: zodResolver(updateUserSchema) as unknown as Resolver<UserFormValues>,
    defaultValues: {
      role: user.role,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      teacher: user.teacher
        ? { ...user.teacher, department: user.teacher.department ?? '' }
        : undefined,
      parent: user.parent ? { phone: user.parent.phone ?? '' } : undefined,
      student: user.student ?? undefined,
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    try {
      await update.mutateAsync(values as UpdateUserInput);
      onDone();
    } catch (err) {
      applyServerErrors(err, setError);
    }
  });

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {errors.root && <Alert>{errors.root.message}</Alert>}
      <BasicFields register={register} errors={errors} />
      <ProfileFields role={user.role} register={register} errors={errors} />
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? 'Saving…' : 'Save'}
        </Button>
      </div>
    </form>
  );
}

function LinkedList({
  people,
  empty,
  renderAction,
}: {
  people: UserDetail['children'];
  empty: string;
  renderAction?: (p: UserDetail['children'][number]) => React.ReactNode;
}) {
  if (people.length === 0) return <p className="mb-4 text-sm text-slate-500">{empty}</p>;
  return (
    <ul className="mb-4 divide-y divide-slate-100">
      {people.map((p) => (
        <li key={p.id} className="flex items-center justify-between py-2">
          <div>
            <Link
              to={`/users/${p.id}`}
              className="text-sm font-medium text-indigo-700 hover:underline"
            >
              {fullName(p)}
            </Link>
            <p className="text-xs text-slate-500">
              {relationshipLabel(p.relationship)} · {p.email}
            </p>
          </div>
          {renderAction?.(p)}
        </li>
      ))}
    </ul>
  );
}

function UnlinkButton({ parentId, studentId }: { parentId: string; studentId: string }) {
  const unlink = useUnlinkStudent(parentId);
  return (
    <Button variant="ghost" disabled={unlink.isPending} onClick={() => unlink.mutate(studentId)}>
      Unlink
    </Button>
  );
}
