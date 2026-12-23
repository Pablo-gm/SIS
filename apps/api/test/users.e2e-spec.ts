import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { AuthResponse, TemporaryPasswordResponse } from '@sis/shared';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { hashPassword } from '../src/common/password';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Users & auth (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;

  const SUPER = { email: 'root@test.local', password: 'RootPassword1' };

  const login = async (email: string, password: string) => {
    const res = await http.post('/api/auth/login').send({ email, password }).expect(200);
    return res.body as AuthResponse;
  };
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  /** Logs in with a temporary password and sets a permanent one; returns a usable token. */
  const activate = async (
    email: string,
    temporaryPassword: string,
    newPassword = 'NewPassword1',
  ) => {
    const { accessToken } = await login(email, temporaryPassword);
    const res = await http
      .post('/api/auth/change-password')
      .set(auth(accessToken))
      .send({ currentPassword: temporaryPassword, newPassword })
      .expect(200);
    return (res.body as AuthResponse).accessToken;
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());
    prisma = app.get(PrismaService);

    await prisma.user.deleteMany();
    await prisma.loginThrottle.deleteMany();
    await prisma.user.create({
      data: {
        email: SUPER.email,
        passwordHash: await hashPassword(SUPER.password),
        firstName: 'Root',
        lastName: 'User',
        role: 'SUPER_ADMIN',
        mustChangePassword: false,
      },
    });
  });

  afterAll(async () => {
    await app.close();
  });

  let superToken: string;
  let adminToken: string;
  let parentId: string;
  let studentId: string;

  it('rejects unauthenticated requests and bad credentials', async () => {
    await http.get('/api/users').expect(401);
    await http.post('/api/auth/login').send({ email: SUPER.email, password: 'nope' }).expect(401);
    await http.post('/api/auth/login').send({ email: 'bad' }).expect(400);
  });

  it('super admin creates an admin', async () => {
    superToken = (await login(SUPER.email, SUPER.password)).accessToken;
    const res = await http
      .post('/api/users')
      .set(auth(superToken))
      .send({ role: 'ADMIN', firstName: 'Ada', lastName: 'Admin', email: 'ada@test.local' })
      .expect(201);
    const body = res.body as TemporaryPasswordResponse;
    expect(body.user.role).toBe('ADMIN');
    expect(body.user.mustChangePassword).toBe(true);
    expect(body.temporaryPassword).toHaveLength(14);
    expect(JSON.stringify(body)).not.toContain('passwordHash');

    // A temporary password only gets you as far as changing it.
    const { accessToken } = await login('ada@test.local', body.temporaryPassword);
    const blocked = await http.get('/api/users').set(auth(accessToken)).expect(403);
    expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
    await http.get('/api/auth/me').set(auth(accessToken)).expect(200);

    adminToken = await activate('ada@test.local', body.temporaryPassword);
    await http.get('/api/users').set(auth(adminToken)).expect(200);
  });

  it('rejects duplicate emails', async () => {
    await http
      .post('/api/users')
      .set(auth(superToken))
      .send({ role: 'ADMIN', firstName: 'X', lastName: 'Y', email: 'ADA@test.local' })
      .expect(409);
  });

  it('admin can create teachers, parents and students', async () => {
    await http
      .post('/api/users')
      .set(auth(adminToken))
      .send({
        role: 'TEACHER',
        firstName: 'Tom',
        lastName: 'Teacher',
        email: 'tom@test.local',
        teacher: { employeeNumber: 'E-1', department: 'Math' },
      })
      .expect(201);

    const parent = await http
      .post('/api/users')
      .set(auth(adminToken))
      .send({
        role: 'PARENT',
        firstName: 'Pat',
        lastName: 'Parent',
        email: 'pat@test.local',
        parent: { phone: '555-0100' },
      })
      .expect(201);
    parentId = parent.body.user.id;

    const student = await http
      .post('/api/users')
      .set(auth(adminToken))
      .send({
        role: 'STUDENT',
        firstName: 'Sam',
        lastName: 'Student',
        email: 'sam@test.local',
        student: { studentNumber: 'S-1', dateOfBirth: '2013-05-20', gradeLevel: '6' },
      })
      .expect(201);
    studentId = student.body.user.id;
    expect(student.body.user.student).toEqual({
      studentNumber: 'S-1',
      dateOfBirth: '2013-05-20',
      gradeLevel: '6',
    });
  });

  it('admin cannot create admins or super admins', async () => {
    for (const role of ['ADMIN', 'SUPER_ADMIN']) {
      await http
        .post('/api/users')
        .set(auth(adminToken))
        .send({ role, firstName: 'No', lastName: 'Way', email: `${role}@test.local` })
        .expect(403);
    }
  });

  it('validates role-specific fields', async () => {
    const res = await http
      .post('/api/users')
      .set(auth(adminToken))
      .send({ role: 'STUDENT', firstName: 'A', lastName: 'B', email: 'ab@test.local' })
      .expect(400);
    expect(res.body.errors.some((e: { path: string }) => e.path === 'student')).toBe(true);
  });

  it('teachers cannot manage users', async () => {
    const reset = await http
      .post(
        `/api/users/${(await prisma.user.findUniqueOrThrow({ where: { email: 'tom@test.local' } })).id}/reset-password`,
      )
      .set(auth(adminToken))
      .expect(200);
    const teacherToken = await activate('tom@test.local', reset.body.temporaryPassword);
    await http
      .post('/api/users')
      .set(auth(teacherToken))
      .send({ role: 'STUDENT', firstName: 'A', lastName: 'B', email: 'x@test.local' })
      .expect(403);
    await http.get('/api/users').set(auth(teacherToken)).expect(403);
  });

  it('lists and searches users', async () => {
    const res = await http
      .get('/api/users?role=STUDENT&search=sam')
      .set(auth(adminToken))
      .expect(200);
    expect(res.body.total).toBe(1);
    expect(res.body.items[0].email).toBe('sam@test.local');
  });

  it('links and unlinks a student to a parent', async () => {
    const linked = await http
      .post(`/api/users/${parentId}/students`)
      .set(auth(adminToken))
      .send({ studentId, relationship: 'GUARDIAN' })
      .expect(200);
    expect(linked.body.children).toHaveLength(1);
    expect(linked.body.children[0]).toMatchObject({ id: studentId, relationship: 'GUARDIAN' });

    const student = await http.get(`/api/users/${studentId}`).set(auth(adminToken)).expect(200);
    expect(student.body.guardians[0].id).toBe(parentId);

    // Only students can be linked as children.
    await http
      .post(`/api/users/${parentId}/students`)
      .set(auth(adminToken))
      .send({ studentId: parentId, relationship: 'OTHER' })
      .expect(400);

    const unlinked = await http
      .delete(`/api/users/${parentId}/students/${studentId}`)
      .set(auth(adminToken))
      .expect(200);
    expect(unlinked.body.children).toHaveLength(0);
  });

  it('updates profile details', async () => {
    const res = await http
      .patch(`/api/users/${studentId}`)
      .set(auth(adminToken))
      .send({ firstName: 'Samuel', student: { gradeLevel: '7' } })
      .expect(200);
    expect(res.body.firstName).toBe('Samuel');
    expect(res.body.student.gradeLevel).toBe('7');

    await http
      .patch(`/api/users/${studentId}`)
      .set(auth(adminToken))
      .send({ teacher: { employeeNumber: 'X' } })
      .expect(400);
  });

  it('disabled users cannot log in and lose their sessions', async () => {
    const reset = await http
      .post(`/api/users/${studentId}/reset-password`)
      .set(auth(adminToken))
      .expect(200);
    const studentToken = await activate('sam@test.local', reset.body.temporaryPassword);
    await http.get('/api/auth/me').set(auth(studentToken)).expect(200);

    await http
      .patch(`/api/users/${studentId}/status`)
      .set(auth(adminToken))
      .send({ status: 'DISABLED' })
      .expect(200);

    await http.get('/api/auth/me').set(auth(studentToken)).expect(401);
    await http
      .post('/api/auth/login')
      .send({ email: 'sam@test.local', password: 'NewPassword1' })
      .expect(401);
  });

  it('protects super admins', async () => {
    const me = await http.get('/api/auth/me').set(auth(superToken)).expect(200);
    await http
      .patch(`/api/users/${me.body.id}/status`)
      .set(auth(superToken))
      .send({ status: 'DISABLED' })
      .expect(400);
    await http
      .patch(`/api/users/${me.body.id}/status`)
      .set(auth(adminToken))
      .send({ status: 'DISABLED' })
      .expect(403);
  });

  const cookieOf = (res: request.Response) => {
    const header = res.headers['set-cookie'] as unknown as string[] | undefined;
    const cookie = header?.find((c) => c.startsWith('sis_rt='));
    if (!cookie) throw new Error('No refresh cookie set');
    return cookie.split(';')[0];
  };
  const refreshWith = (cookie: string) => http.post('/api/auth/refresh').set('Cookie', cookie);
  /** Pretends a refresh token was rotated long enough ago to be outside the grace window. */
  const ageRotation = (cookie: string) =>
    prisma.refreshToken.update({
      where: { id: cookie.slice('sis_rt='.length).split('.')[0] },
      data: { revokedAt: new Date(Date.now() - 60_000) },
    });

  it('lets two tabs refresh with the same cookie at once', async () => {
    const original = cookieOf(await http.post('/api/auth/login').send(SUPER).expect(200));
    const [a, b] = await Promise.all([refreshWith(original), refreshWith(original)]);
    expect([a.status, b.status]).toEqual([200, 200]);
    await refreshWith(cookieOf(a)).expect(200);
    await refreshWith(cookieOf(b)).expect(200);
  });

  it('treats reuse of a rotated token after the grace window as theft', async () => {
    const original = cookieOf(await http.post('/api/auth/login').send(SUPER).expect(200));
    const current = cookieOf(await refreshWith(original).expect(200));
    await ageRotation(original);

    await refreshWith(original).expect(401);
    // Every session for the user was ended, including the legitimate one.
    await refreshWith(current).expect(401);
  });

  it('does not revive a session that was logged out within the grace window', async () => {
    const original = cookieOf(await http.post('/api/auth/login').send(SUPER).expect(200));
    const current = cookieOf(await refreshWith(original).expect(200));
    await http.post('/api/auth/logout').set('Cookie', current).expect(204);
    await refreshWith(original).expect(401);
  });

  it('locks an account after 5 failed sign-ins until an admin resets the password', async () => {
    const tom = { email: 'tom@test.local', password: 'NewPassword1' };
    for (let i = 0; i < 5; i++) {
      await http
        .post('/api/auth/login')
        .send({ ...tom, password: 'WrongPassword1' })
        .expect(401);
    }
    // Locked: even the right password is refused.
    const locked = await http.post('/api/auth/login').send(tom).expect(429);
    expect(locked.body.code).toBe('TOO_MANY_ATTEMPTS');
    expect(locked.headers['retry-after']).toBe('60');
    expect(locked.body.message).toBe('Too many sign-in attempts. Try again in 1 minute.');

    // Other accounts from the same address are unaffected.
    await login(SUPER.email, SUPER.password);

    const tomId = (await prisma.user.findUniqueOrThrow({ where: { email: tom.email } })).id;
    const reset = await http
      .post(`/api/users/${tomId}/reset-password`)
      .set(auth(adminToken))
      .expect(200);
    await login(tom.email, reset.body.temporaryPassword);
  });

  it('counts parallel guesses before checking the password', async () => {
    const email = 'nobody@test.local';
    const results = await Promise.all(
      Array.from({ length: 12 }, () =>
        http.post('/api/auth/login').send({ email, password: 'Guess12345' }),
      ),
    );
    const statuses = results.map((r) => r.status);
    expect(statuses.filter((s) => s === 401)).toHaveLength(5);
    expect(statuses.filter((s) => s === 429)).toHaveLength(7);
  });

  const signIn = (email: string, password: string) =>
    http.post('/api/auth/login').send({ email, password });
  /** Uses up an account's attempts, so that it is locked. */
  const lockAccount = async (email: string) => {
    for (let i = 0; i < 5; i++) await signIn(email, 'WrongPassword1').expect(401);
    await signIn(email, 'WrongPassword1').expect(429);
  };
  /** Pretends the account's lock has just run out. */
  const expireLock = (email: string) =>
    prisma.loginThrottle.update({
      where: { key: `account:${email}` },
      data: { lockedUntil: new Date(Date.now() - 1000) },
    });

  it('accepts the right password once a lock has run out', async () => {
    await lockAccount(SUPER.email);
    await expireLock(SUPER.email);
    await login(SUPER.email, SUPER.password);
    // The counter was cleared, so a typo doesn't lock the account again.
    await signIn(SUPER.email, 'WrongPassword1').expect(401);
    await login(SUPER.email, SUPER.password);
  });

  it('allows one guess after a lock runs out, then locks for twice as long', async () => {
    const email = 'nobody-serial@test.local';
    await lockAccount(email);
    await expireLock(email);

    const results = await Promise.all(
      Array.from({ length: 5 }, () => signIn(email, 'WrongPassword1')),
    );
    expect(results.map((r) => r.status).sort()).toEqual([401, 429, 429, 429, 429]);
    const wait = Number((await signIn(email, 'WrongPassword1').expect(429)).headers['retry-after']);
    expect(wait).toBeGreaterThan(60);
    expect(wait).toBeLessThanOrEqual(120);
  });

  describe('per-IP limit', () => {
    const MINUTE = 60_000;
    const setIpCounter = async (attempts: number, windowAgeMs: number) => {
      await signIn(SUPER.email, SUPER.password).expect(200); // Makes sure the row exists.
      await prisma.loginThrottle.updateMany({
        where: { key: { startsWith: 'ip:' } },
        data: { attempts, windowStartedAt: new Date(Date.now() - windowAgeMs) },
      });
    };
    afterEach(() => prisma.loginThrottle.deleteMany({ where: { key: { startsWith: 'ip:' } } }));

    it('locks the address after 50 failures within 15 minutes', async () => {
      await setIpCounter(50, 14 * MINUTE);
      await signIn('someone@test.local', 'WrongPassword1').expect(429);
      await signIn(SUPER.email, SUPER.password).expect(429);
    });

    it('forgets failures from before the window, even on a busy network', async () => {
      // The last attempt was only moments ago, but the window started over 15 minutes ago.
      await setIpCounter(50, 16 * MINUTE);
      await signIn('someone@test.local', 'WrongPassword1').expect(401);
      const row = await prisma.loginThrottle.findFirstOrThrow({
        where: { key: { startsWith: 'ip:' } },
      });
      expect(row.attempts).toBe(1);
    });
  });

  it('limits guesses of the current password until an admin resets it', async () => {
    const tom = await prisma.user.findUniqueOrThrow({ where: { email: 'tom@test.local' } });
    const resetTom = async () =>
      (await http.post(`/api/users/${tom.id}/reset-password`).set(auth(adminToken)).expect(200))
        .body.temporaryPassword as string;
    const change = (token: string, currentPassword: string) =>
      http
        .post('/api/auth/change-password')
        .set(auth(token))
        .send({ currentPassword, newPassword: 'AnotherPassword1' });

    const password = await resetTom();
    const { accessToken } = await login(tom.email, password);
    for (let i = 0; i < 5; i++) await change(accessToken, 'WrongPassword1').expect(400);
    const locked = await change(accessToken, password).expect(429);
    expect(locked.body.message).toBe('Too many password attempts. Try again in 1 minute.');

    await activate(tom.email, await resetTom());
  });
});
