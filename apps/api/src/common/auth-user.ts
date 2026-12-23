import type { Request } from 'express';
import type { Prisma } from '../generated/prisma/client';

/** Fields loaded for the signed-in user on every authenticated request. */
export const authUserSelect = {
  id: true,
  email: true,
  firstName: true,
  lastName: true,
  role: true,
  status: true,
  mustChangePassword: true,
  createdAt: true,
  updatedAt: true,
} satisfies Prisma.UserSelect;

export type AuthUser = Prisma.UserGetPayload<{ select: typeof authUserSelect }>;

export interface AuthenticatedRequest extends Request {
  user: AuthUser;
}

export interface AccessTokenPayload {
  sub: string;
  /** Session id. */
  sid: string;
}
