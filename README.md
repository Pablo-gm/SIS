# SIS — Student Information System

TypeScript monorepo: **NestJS + PostgreSQL (Prisma)** API and a **React + Vite** web app, sharing Zod schemas and role rules.

```
apps/api         NestJS API (auth, users, academics) — Prisma schema in apps/api/prisma
apps/web         React + Vite + Tailwind front end
packages/shared  Roles, permission rules (canManage), Zod schemas, API types
```

## Roles

| Role                     | Can manage (create / edit / disable / reset password) |
| ------------------------ | ----------------------------------------------------- |
| Super Admin              | everyone, including other super admins                |
| Admin                    | teachers, parents, students                           |
| Teacher, Parent, Student | nobody (for now)                                      |

Users are created only by admins. Each new account gets a temporary password, shown once, and must change it on first sign-in.

## Classes and enrollment

- **School levels** (Primary, High school …) each have their own **periods** within a shared **school year**, so one level can use trimesters while another uses semesters. One school year is the current one.
- **Groups** (6-A) belong to a year and level. A student has at most one group per year.
- **Classes** are a subject taught to a group, or a named elective without a group. Their students are the group's members plus any added individually. They can have several teachers.
- Only admins make changes. Teachers see the classes they teach and the names and student numbers of their active students; students see their own classes; parents see their children's. All three see only the current year.
- Whatever is still in use (a level, year, subject or group) can't be deleted.

## Sign-in security

- **Per account:** 5 attempts, then a lock that doubles each time (1, 2, 4 … 60 minutes). It is cleared by a successful sign-in or by an admin resetting the password. When a lock runs out, one more attempt is allowed before the next lock. While locked, even the correct password gets `429` with a `Retry-After` header.
- **Per IP:** 50 failed attempts in 15 minutes locks that address for 15 minutes (successful sign-ins don't count, so shared school networks are fine). The count starts over every 15 minutes. Set `TRUST_PROXY` when running behind a reverse proxy.
- **Changing a password:** wrong current passwords are limited per user in the same way as sign-ins, but counted separately.
- **Sessions across tabs:** tabs share the session over a `BroadcastChannel` and take turns refreshing through a Web Lock. The API accepts a just-rotated refresh token for 10 seconds, so simultaneous refreshes don't look like token theft; reuse after that ends all of the user's sessions, unless the new token was never used (the browser lost the connection before receiving it).
- **Ending sessions:** every token belongs to a session that is checked on each request, so signing out, changing or resetting a password, and disabling an account also cut off access tokens at once.
- **Cleaning up:** every hour the API deletes sessions and refresh tokens that expired over 7 days ago, and sign-in counters idle for 24 hours.

## Setup

Requirements: Node 24+, pnpm, PostgreSQL 16 (local install, or `docker compose up -d`).

```bash
pnpm install                        # also builds packages/shared and generates the Prisma client
cp apps/api/.env.example apps/api/.env   # then set JWT_ACCESS_SECRET and the DB URLs
pnpm --filter api db:migrate        # create / migrate the database
pnpm --filter api seed              # create the first super admin from SEED_ADMIN_* in .env
pnpm dev                            # API on :3000, web on http://localhost:5173
```

Sign in with `SEED_ADMIN_EMAIL` / `SEED_ADMIN_PASSWORD`; you'll be asked to set a new password.

## Tests

```bash
pnpm test                    # unit tests: shared (Vitest), api (Jest), web (Vitest + Testing Library)
pnpm --filter api test:e2e   # API end-to-end tests against TEST_DATABASE_URL (its data is wiped)
```

GitHub Actions runs the formatting check, type checks, all tests and the build on every push (`.github/workflows/ci.yml`).

## API overview (`/api`)

| Method        | Path                               | Notes                                                          |
| ------------- | ---------------------------------- | -------------------------------------------------------------- |
| POST          | `/auth/login`                      | returns access token; sets httpOnly refresh cookie             |
| POST          | `/auth/refresh`                    | rotates the refresh token                                      |
| POST          | `/auth/logout`                     |                                                                |
| GET           | `/auth/me`                         |                                                                |
| POST          | `/auth/change-password`            | required after a temporary password                            |
| GET / POST    | `/users`                           | list (`role`, `status`, `search`, `page`, `pageSize`) / create |
| GET / PATCH   | `/users/:id`                       | detail / update                                                |
| PATCH         | `/users/:id/status`                | `ACTIVE` / `DISABLED`                                          |
| POST          | `/users/:id/reset-password`        | issues a new temporary password                                |
| POST / DELETE | `/users/:id/students[/:studentId]` | link / unlink a parent and a student                           |

Admins only (all can be listed, created, edited with `PATCH` and deleted):

| Path                          | Notes                                                                             |
| ----------------------------- | --------------------------------------------------------------------------------- |
| `/school-levels`, `/subjects` | just a name                                                                       |
| `/school-years`               | `POST /:id/make-current`; periods under `/:id/periods`                            |
| `/groups`                     | list needs `schoolYearId`; members under `/:id/students` (`move` to change group) |
| `/classes`                    | list needs `schoolYearId`; people under `/:id/teachers` and `/:id/students`       |

Teachers, students and parents:

| Method | Path              | Notes                                                |
| ------ | ----------------- | ---------------------------------------------------- |
| GET    | `/my/classes`     | own classes, or each child's for parents             |
| GET    | `/my/classes/:id` | teachers only: a class they teach, with its students |
