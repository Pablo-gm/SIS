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

  describe('groups and classes', () => {
    let year: SchoolYear;
    let levelId: string;
    let mathId: string;
    const createGroup = async (name: string, schoolYearId = year.id) =>
      (await admin.post('/groups', { name, schoolYearId, levelId, gradeLevel: '6' }).expect(201))
        .body.id as string;
    const createClass = async (body: object) =>
      (
        await admin
          .post('/classes', { schoolYearId: year.id, subjectId: mathId, ...body })
          .expect(201)
      ).body.id as string;
    const names = (people: { firstName: string }[]) => people.map((p) => p.firstName);

    beforeEach(async () => {
      year = await createYear('2026-27');
      levelId = await createLevel('Middle');
      mathId = await createSubject('Math');
    });

    it('allows one group per student and year, and moves only when told to', async () => {
      const [a, b] = [await createGroup('6-A'), await createGroup('6-B')];
      const [ana, ben] = [await createUser('STUDENT', 'ana'), await createUser('STUDENT', 'ben')];
      await admin.post(`/groups/${a}/students`, { userIds: [ana.id] }).expect(200);
      // Adding again changes nothing.
      await admin.post(`/groups/${a}/students`, { userIds: [ana.id] }).expect(200);

      const both = { userIds: [ana.id, ben.id] };
      const refused = await admin.post(`/groups/${b}/students`, both).expect(409);
      expect(refused.body).toMatchObject({
        code: 'ALREADY_IN_GROUP',
        message: 'Already in another group this year: ana Test (6-A)',
      });
      expect((await admin.get(`/groups/${b}`).expect(200)).body.students).toEqual([]);

      const moved = await admin.post(`/groups/${b}/students`, { ...both, move: true }).expect(200);
      expect(names(moved.body.students)).toEqual(['ana', 'ben']);
      expect((await admin.get(`/groups/${a}`).expect(200)).body.studentCount).toBe(0);

      // Another year is separate.
      const next = await createYear('2027-28', '2027-08-01', '2028-06-30');
      const later = await createGroup('7-A', next.id);
      await admin.post(`/groups/${later}/students`, both).expect(200);
    });

    it('never puts a student in two groups when requests race', async () => {
      const groups = [await createGroup('6-A'), await createGroup('6-B')];
      const ana = await createUser('STUDENT', 'ana');
      const results = await Promise.all(
        groups.map((g) => admin.post(`/groups/${g}/students`, { userIds: [ana.id] })),
      );
      expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
      expect(await prisma.groupMember.count()).toBe(1);
    });

    it('adds only active users with the right role', async () => {
      const groupId = await createGroup('6-A');
      const classId = await createClass({ groupId });
      const student = await createUser('STUDENT', 'ana');
      const teacher = await createUser('TEACHER', 'tom');
      const gone = await createUser('STUDENT', 'gone', 'DISABLED');
      const add = (path: string, ...userIds: string[]) => admin.post(path, { userIds });

      await add(`/groups/${groupId}/students`, student.id, teacher.id).expect(400);
      await add(`/groups/${groupId}/students`, gone.id).expect(400);
      await add(`/classes/${classId}/students`, gone.id).expect(400);
      await add(`/classes/${classId}/teachers`, student.id).expect(400);
      expect(await prisma.groupMember.count()).toBe(0);
    });

    it('combines the group and individual students in a class without repeats', async () => {
      const groupId = await createGroup('6-A');
      const classId = await createClass({ groupId });
      const [ana, ben] = [await createUser('STUDENT', 'ana'), await createUser('STUDENT', 'ben')];
      await createUser('STUDENT', 'outsider');

      await admin.post(`/classes/${classId}/students`, { userIds: [ben.id] }).expect(200);
      await admin.post(`/groups/${groupId}/students`, { userIds: [ana.id, ben.id] }).expect(200);
      await admin.post(`/classes/${classId}/students`, { userIds: [ana.id] }).expect(400);

      const res = await admin.get(`/classes/${classId}`).expect(200);
      expect(res.body.students).toEqual([
        expect.objectContaining({ id: ana.id, viaGroup: true, addedIndividually: false }),
        expect.objectContaining({ id: ben.id, viaGroup: true, addedIndividually: true }),
      ]);

      await admin.delete(`/classes/${classId}/students/${ana.id}`).expect(404);
      await admin.delete(`/groups/${groupId}/students/${ben.id}`).expect(200);
      const after = await admin.get(`/classes/${classId}`).expect(200);
      expect(after.body.students[1]).toMatchObject({ viaGroup: false, addedIndividually: true });
    });

    it('gives an elective only the students added to it', async () => {
      const groupId = await createGroup('6-A');
      const ana = await createUser('STUDENT', 'ana');
      const ben = await createUser('STUDENT', 'ben');
      await admin.post(`/groups/${groupId}/students`, { userIds: [ana.id] }).expect(200);

      const classId = await createClass({ name: 'Club', levelId });
      const res = await admin
        .post(`/classes/${classId}/students`, { userIds: [ben.id] })
        .expect(200);
      expect(names(res.body.students)).toEqual(['ben']);
      expect(res.body.students[0]).toMatchObject({ viaGroup: false, addedIndividually: true });
      await admin.patch(`/classes/${classId}`, { name: 'Math club', levelId }).expect(200);
    });

    it('supports several teachers per class', async () => {
      const classId = await createClass({ groupId: await createGroup('6-A') });
      const [tom, uma] = [await createUser('TEACHER', 'tom'), await createUser('TEACHER', 'uma')];
      const res = await admin
        .post(`/classes/${classId}/teachers`, { userIds: [uma.id, tom.id] })
        .expect(200);
      expect(names(res.body.teachers)).toEqual(['tom', 'uma']);
      const after = await admin.delete(`/classes/${classId}/teachers/${tom.id}`).expect(200);
      expect(names(after.body.teachers)).toEqual(['uma']);
    });

    it("keeps a class in its group's year and level", async () => {
      const groupId = await createGroup('6-A');
      const next = await createYear('2027-28', '2027-08-01', '2028-06-30');
      await admin
        .post('/classes', { schoolYearId: next.id, subjectId: mathId, groupId })
        .expect(400);

      const classId = await createClass({ groupId });
      const again = await admin
        .post('/classes', { schoolYearId: year.id, subjectId: mathId, groupId })
        .expect(409);
      expect(again.body.message).toBe('This group already has a class in this subject');

      const high = await createLevel('High');
      await admin
        .patch(`/groups/${groupId}`, { name: '10-A', levelId: high, gradeLevel: '10' })
        .expect(200);
      const res = await admin.get(`/classes/${classId}`).expect(200);
      expect(res.body).toMatchObject({ level: { name: 'High' }, group: { name: '10-A' } });
    });

    it('refuses to delete what is in use', async () => {
      const groupId = await createGroup('6-A');
      const classId = await createClass({ groupId });
      const paths = [`/school-years/${year.id}`, `/subjects/${mathId}`, `/groups/${groupId}`];
      for (const path of paths) await admin.delete(path).expect(409);

      const ana = await createUser('STUDENT', 'ana');
      await admin.post(`/classes/${classId}/students`, { userIds: [ana.id] }).expect(200);
      await admin.delete(`/classes/${classId}`).expect(204);
      for (const path of paths.reverse()) await admin.delete(path).expect(204);
      expect(await prisma.user.count({ where: { id: ana.id } })).toBe(1);
    });

    describe('what teachers, students and parents see', () => {
      let groupMath: string;
      let club: string;

      /** Ana is in 6-A and the club, Ben only in 6-A. Tom teaches 6-A, Uma the club. */
      beforeEach(async () => {
        const ids: Record<string, string> = {};
        for (const key of ['ana', 'ben']) ids[key] = (await createUser('STUDENT', key)).id;
        for (const key of ['tom', 'uma']) ids[key] = (await createUser('TEACHER', key)).id;
        ids.pat = (await createUser('PARENT', 'pat')).id;
        await prisma.parentStudent.create({
          data: { parentId: ids.pat, studentId: ids.ana, relationship: 'MOTHER' },
        });

        const groupId = await createGroup('6-A');
        groupMath = await createClass({ groupId });
        club = await createClass({ name: 'Club', levelId });
        const add = (path: string, ...userIds: string[]) =>
          admin.post(path, { userIds }).expect(200);
        await add(`/groups/${groupId}/students`, ids.ana, ids.ben);
        await add(`/classes/${club}/students`, ids.ana);
        await add(`/classes/${groupMath}/teachers`, ids.tom);
        await add(`/classes/${club}/teachers`, ids.uma);
      });

      const classIds = (body: { classes: { id: string }[] }) => body.classes.map((c) => c.id);

      it('shows teachers their classes and rosters, without private details', async () => {
        await prisma.user.update({
          where: { email: 'ben@school.test' },
          data: { status: 'DISABLED' },
        });
        const tom = await signIn('tom');
        const mine = await tom.get('/my/classes').expect(200);
        expect(classIds(mine.body)).toEqual([groupMath]);
        expect(mine.body.schoolYear.name).toBe('2026-27');

        const detail = await tom.get(`/my/classes/${groupMath}`).expect(200);
        expect(detail.body.students).toEqual([
          { id: expect.any(String), firstName: 'ana', lastName: 'Test', studentNumber: 'N-ana' },
        ]);
        await tom.get(`/my/classes/${club}`).expect(404);
      });

      it('shows students their own classes and teachers, but no classmates', async () => {
        const [ana, ben] = [await signIn('ana'), await signIn('ben')];
        const res = await ana.get('/my/classes').expect(200);
        expect(classIds(res.body)).toEqual([groupMath, club]);
        expect(names(res.body.classes[0].teachers)).toEqual(['tom']);
        expect(JSON.stringify(res.body)).not.toMatch(/ben|@/);
        expect(classIds((await ben.get('/my/classes').expect(200)).body)).toEqual([groupMath]);
        await ana.get(`/my/classes/${groupMath}`).expect(403);
      });

      it("shows parents only their own children's classes", async () => {
        const res = await (await signIn('pat')).get('/my/classes').expect(200);
        expect(res.body.classes).toEqual([]);
        expect(res.body.children).toHaveLength(1);
        expect(res.body.children[0].student.firstName).toBe('ana');
        expect(classIds(res.body.children[0])).toEqual([groupMath, club]);
        expect(JSON.stringify(res.body)).not.toMatch(/ben|@/);
      });

      it('shows only the current school year', async () => {
        const next = await createYear('2027-28', '2027-08-01', '2028-06-30');
        await admin.post(`/school-years/${next.id}/make-current`).expect(200);
        const tom = await signIn('tom');
        const res = await tom.get('/my/classes').expect(200);
        expect(res.body).toEqual({
          schoolYear: { id: next.id, name: '2027-28' },
          classes: [],
          children: [],
        });
        await tom.get(`/my/classes/${groupMath}`).expect(404);
      });

      it('keeps everyone but admins out of the admin routes', async () => {
        const some = groupMath;
        const routes: ['get' | 'post' | 'patch' | 'delete', string][] = [];
        for (const path of [
          '/school-levels',
          '/subjects',
          '/school-years',
          '/groups',
          '/classes',
        ]) {
          routes.push(['get', path], ['post', path]);
          routes.push(['patch', `${path}/${some}`], ['delete', `${path}/${some}`]);
        }
        routes.push(['get', `/groups/${some}`], ['get', `/classes/${some}`]);
        routes.push(['post', `/school-years/${some}/make-current`]);
        routes.push(['post', `/school-years/${some}/periods`]);
        routes.push(['patch', `/school-years/${some}/periods/${some}`]);
        routes.push(['delete', `/school-years/${some}/periods/${some}`]);
        for (const list of ['groups/%/students', 'classes/%/students', 'classes/%/teachers']) {
          const path = `/${list.replace('%', some)}`;
          routes.push(['post', path], ['delete', `${path}/${some}`]);
        }
        for (const key of ['tom', 'ana', 'pat']) {
          const client = await signIn(key);
          for (const [method, path] of routes) {
            const { status } = await client[method](path);
            expect(`${key} ${method} ${path} ${status}`).toBe(`${key} ${method} ${path} 403`);
          }
        }
        await admin.get('/my/classes').expect(403);
      });
    });
  });
});
