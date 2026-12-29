import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { AuthResponse, Role, SchoolYear } from '@sis/shared';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { hashPassword } from '../src/common/password';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Academics (e2e)', () => {
  const PASSWORD = 'SchoolPassword1';
  let app: INestApplication;
  let prisma: PrismaService;
  let http: ReturnType<typeof request>;
  let passwordHash: string;
  let admin: Client;

  type Client = ReturnType<typeof clientFor>;
  const clientFor = (token: string) => {
    const send = (method: 'get' | 'post' | 'patch' | 'delete') => (path: string, body?: object) =>
      http[method](`/api${path}`).set('Authorization', `Bearer ${token}`).send(body);
    return { get: send('get'), post: send('post'), patch: send('patch'), delete: send('delete') };
  };

  /** Creates an active user; people are named after their email. */
  const createUser = (role: Role, key: string, status: 'ACTIVE' | 'DISABLED' = 'ACTIVE') =>
    prisma.user.create({
      data: {
        email: `${key}@school.test`,
        firstName: key,
        lastName: 'Test',
        role,
        status,
        passwordHash,
        mustChangePassword: false,
        ...(role === 'STUDENT' && {
          studentProfile: {
            create: {
              studentNumber: `N-${key}`,
              dateOfBirth: new Date('2012-03-04'),
              gradeLevel: '6',
            },
          },
        }),
      },
    });
  const signIn = async (key: string) => {
    const res = await http
      .post('/api/auth/login')
      .send({ email: `${key}@school.test`, password: PASSWORD })
      .expect(200);
    return clientFor((res.body as AuthResponse).accessToken);
  };

  const clearAll = async () => {
    await prisma.schoolClass.deleteMany();
    await prisma.groupMember.deleteMany();
    await prisma.studentGroup.deleteMany();
    await prisma.schoolYear.deleteMany();
    await prisma.schoolLevel.deleteMany();
    await prisma.subject.deleteMany();
    await prisma.user.deleteMany();
    await prisma.loginThrottle.deleteMany();
  };

  const createLevel = async (name: string) =>
    (await admin.post('/school-levels', { name }).expect(201)).body.id as string;
  const createSubject = async (name: string) =>
    (await admin.post('/subjects', { name }).expect(201)).body.id as string;
  const createYear = async (name: string, startsOn = '2026-08-01', endsOn = '2027-06-30') =>
    (await admin.post('/school-years', { name, startsOn, endsOn }).expect(201)).body as SchoolYear;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    http = request(app.getHttpServer());
    prisma = app.get(PrismaService);
    passwordHash = await hashPassword(PASSWORD);
  });
  beforeEach(async () => {
    await clearAll();
    await createUser('ADMIN', 'admin');
    admin = await signIn('admin');
  });
  afterAll(async () => {
    await clearAll();
    await app.close();
  });

  describe('school years', () => {
    it('gives each level its own periods within one year', async () => {
      const [high, middle] = [await createLevel('High'), await createLevel('Middle')];
      const year = await createYear('2026-27');
      const add = (levelId: string, name: string, startsOn: string, endsOn: string) =>
        admin.post(`/school-years/${year.id}/periods`, { levelId, name, startsOn, endsOn });

      await add(high, 'Semester 1', '2026-08-01', '2026-12-31').expect(201);
      const res = await add(middle, 'Trimester 1', '2026-08-01', '2026-11-15').expect(201);
      expect(res.body.periods).toHaveLength(2);

      const overlap = await add(high, 'Semester 2', '2026-12-31', '2027-06-30').expect(400);
      expect(overlap.body.message).toBe('Semester 1 and Semester 2 overlap');
      await add(high, 'Semester 2', '2027-01-01', '2027-07-01').expect(400);
      await add(high, 'Semester 1', '2027-01-01', '2027-06-30').expect(409);
      // The rejected periods were rolled back.
      expect(await prisma.period.count()).toBe(2);

      // The year can't shrink past its periods either.
      const shrunk = { name: '2026-27', startsOn: '2026-09-01', endsOn: '2027-06-30' };
      await admin.patch(`/school-years/${year.id}`, shrunk).expect(400);
    });

    it('never saves overlapping periods sent at the same time', async () => {
      const levelId = await createLevel('High');
      const year = await createYear('2026-27');
      const results = await Promise.all(
        ['A', 'B', 'C', 'D'].map((name) =>
          admin.post(`/school-years/${year.id}/periods`, {
            levelId,
            name,
            startsOn: '2026-08-01',
            endsOn: '2026-12-31',
          }),
        ),
      );
      expect(results.map((r) => r.status).sort()).toEqual([201, 400, 400, 400]);
    });

    it('only changes periods through their own year', async () => {
      const levelId = await createLevel('High');
      const [a, b] = [await createYear('A'), await createYear('B')];
      const period = { levelId, name: 'S1', startsOn: '2026-08-01', endsOn: '2026-12-31' };
      const res = await admin.post(`/school-years/${a.id}/periods`, period).expect(201);
      const periodId = res.body.periods[0].id as string;
      await admin.patch(`/school-years/${b.id}/periods/${periodId}`, period).expect(404);
      await admin.delete(`/school-years/${b.id}/periods/${periodId}`).expect(404);
      await admin.delete(`/school-years/${a.id}/periods/${periodId}`).expect(200);
    });

    it('always has exactly one current year', async () => {
      const first = await createYear('2025-26', '2025-08-01', '2026-06-30');
      const others = [await createYear('2026-27'), await createYear('2027-28')];
      expect([first, ...others].map((y) => y.isCurrent)).toEqual([true, false, false]);

      await Promise.all(
        others.map((y) => admin.post(`/school-years/${y.id}/make-current`).expect(200)),
      );
      expect(await prisma.schoolYear.count({ where: { isCurrent: true } })).toBe(1);

      const current = await prisma.schoolYear.findFirstOrThrow({ where: { isCurrent: true } });
      await admin.delete(`/school-years/${current.id}`).expect(400);
      await admin.delete(`/school-years/${first.id}`).expect(204);
    });
  });

  it('names the field when a name is taken, and explains what is still in use', async () => {
    const levelId = await createLevel('High');
    const taken = await admin.post('/school-levels', { name: ' High ' }).expect(409);
    expect(taken.body.errors).toEqual([{ path: 'name', message: 'This name is already in use' }]);

    const year = await createYear('2026-27');
    const period = { name: 'S1', startsOn: '2026-08-01', endsOn: '2026-12-31' };
    await admin.post(`/school-years/${year.id}/periods`, { ...period, levelId }).expect(201);
    const used = await admin.delete(`/school-levels/${levelId}`).expect(409);
    expect(used.body.message).toBe("This is still in use, so it can't be deleted");

    const missing = '00000000-0000-4000-8000-000000000000';
    await admin
      .post(`/school-years/${year.id}/periods`, { ...period, name: 'S2', levelId: missing })
      .expect(400);
    await admin.delete(`/subjects/${missing}`).expect(404);
  });
});
