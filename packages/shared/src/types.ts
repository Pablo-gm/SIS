import type { Relationship, Role, UserStatus } from './roles';

export interface UserSummary {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  role: Role;
  status: UserStatus;
  mustChangePassword: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LinkedUser {
  id: string;
  firstName: string;
  lastName: string;
  email: string;
  relationship: Relationship;
}

export interface UserDetail extends UserSummary {
  teacher: { employeeNumber: string; department: string | null } | null;
  parent: { phone: string | null } | null;
  student: { studentNumber: string; dateOfBirth: string; gradeLevel: string } | null;
  /** For parents: their linked students. */
  children: LinkedUser[];
  /** For students: their linked parents. */
  guardians: LinkedUser[];
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AuthResponse {
  accessToken: string;
  user: UserSummary;
}

export interface TemporaryPasswordResponse {
  user: UserDetail;
  temporaryPassword: string;
}

export interface ApiError {
  statusCode: number;
  message: string;
  errors?: { path: string; message: string }[];
}
