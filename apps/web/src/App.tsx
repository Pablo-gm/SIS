import { Navigate, Route, Routes } from 'react-router';
import { ACADEMIC_ADMIN_ROLES, MY_CLASSES_ROLES, USER_ADMIN_ROLES } from '@sis/shared';
import { AppShell } from './components/AppShell';
import { ClassDetailPage } from './features/academics/ClassDetailPage';
import { ClassesPage } from './features/academics/ClassesPage';
import { GroupDetailPage } from './features/academics/GroupDetailPage';
import { GroupsPage } from './features/academics/GroupsPage';
import { MyClassesPage } from './features/academics/MyClassesPage';
import { SchoolYearsPage } from './features/academics/SchoolYearsPage';
import { SubjectsPage } from './features/academics/SubjectsPage';
import { TaughtClassPage } from './features/academics/TaughtClassPage';
import { ChangePasswordPage } from './features/auth/ChangePasswordPage';
import { RequireAuth, RequireRole } from './features/auth/guards';
import { LoginPage } from './features/auth/LoginPage';
import { HomePage } from './features/HomePage';
import { CreateUserPage } from './features/users/CreateUserPage';
import { UserDetailPage } from './features/users/UserDetailPage';
import { UsersListPage } from './features/users/UsersListPage';

export function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route element={<RequireAuth allowPendingPassword />}>
        <Route path="/change-password" element={<ChangePasswordPage />} />
      </Route>
      <Route element={<RequireAuth />}>
        <Route element={<AppShell />}>
          <Route index element={<HomePage />} />
          <Route path="users" element={<RequireRole roles={USER_ADMIN_ROLES} />}>
            <Route index element={<UsersListPage />} />
            <Route path="new" element={<CreateUserPage />} />
            <Route path=":id" element={<UserDetailPage />} />
          </Route>
          <Route element={<RequireRole roles={ACADEMIC_ADMIN_ROLES} />}>
            <Route path="school-years" element={<SchoolYearsPage />} />
            <Route path="subjects" element={<SubjectsPage />} />
            <Route path="groups" element={<GroupsPage />} />
            <Route path="groups/:id" element={<GroupDetailPage />} />
            <Route path="classes" element={<ClassesPage />} />
            <Route path="classes/:id" element={<ClassDetailPage />} />
          </Route>
          <Route element={<RequireRole roles={MY_CLASSES_ROLES} />}>
            <Route path="my-classes" element={<MyClassesPage />} />
          </Route>
          <Route element={<RequireRole roles={['TEACHER']} />}>
            <Route path="my-classes/:id" element={<TaughtClassPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
