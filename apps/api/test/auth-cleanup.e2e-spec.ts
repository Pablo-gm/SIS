import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { AuthCleanupService } from '../src/auth/auth-cleanup.service';
import { hashPassword } from '../src/common/password';
import { PrismaService } from '../src/prisma/prisma.service';

describe('Auth cleanup (e2e)', () => {
  const HOUR = 60 * 60 * 1000;
  const DAY = 24 * HOUR;
  const USER = { email: 'cleanup@test.local', password: 'CleanupPassword1' };
  const fromNow = (ms: number) => new Date(Date.now() + ms);

  let app: INestApplication;
  let prisma: PrismaService;
  let cleanup: AuthCleanupService;
  let userId: string;

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication();
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    cleanup = app.get(AuthCleanupService);
  });

  beforeEach(async () => {
    await prisma.user.deleteMany();
    await prisma.loginThrottle.deleteMany();
    const user = await prisma.user.create({
      data: {
        email: USER.email,
        passwordHash: await hashPassword(USER.password),
        firstName: 'Clean',
        lastName: 'Up',
        role: 'ADMIN',
        mustChangePassword: false,
      },
    });
    userId = user.id;
  });

  afterAll(async () => {
    await app.close();
  });

  /** Creates a session with one refresh token per given expiry. */
  const createSession = (expiries: Date[], revokedAt?: Date) =>
    prisma.session.create({
      data: {
        userId,
        revokedAt,
        refreshTokens: { create: expiries.map((expiresAt) => ({ expiresAt, tokenHash: 'x' })) },
      },
    });

  it('deletes only sessions whose tokens all expired over 7 days ago', async () => {
    await createSession([fromNow(-9 * DAY), fromNow(-8 * DAY)]);
    const recentlyExpired = await createSession([fromNow(-6 * DAY)]);
    const recentlyRevoked = await createSession([fromNow(6 * DAY)], new Date());

    expect(await cleanup.run()).toMatchObject({ sessions: 1, refreshTokens: 0 });

    const left = await prisma.session.findMany({ select: { id: true } });
    expect(left.map((s) => s.id).sort()).toEqual([recentlyExpired.id, recentlyRevoked.id].sort());
    expect(await prisma.refreshToken.count()).toBe(2);
  });

  it('removes old tokens from a session in use, which can still refresh', async () => {
    const http = request(app.getHttpServer());
    const login = await http.post('/api/auth/login').send(USER).expect(200);
    const cookie = (login.headers['set-cookie'] as unknown as string[])[0].split(';')[0];
    const session = await prisma.session.findFirstOrThrow({ where: { userId } });
    const old = await prisma.refreshToken.create({
      data: { sessionId: session.id, tokenHash: 'x', expiresAt: fromNow(-8 * DAY) },
    });

    expect(await cleanup.run()).toMatchObject({ sessions: 0, refreshTokens: 1 });

    expect(await prisma.refreshToken.findUnique({ where: { id: old.id } })).toBeNull();
    await http.post('/api/auth/refresh').set('Cookie', cookie).expect(200);
  });

  it('deletes idle sign-in counters, but not recent or locked ones', async () => {
    await prisma.loginThrottle.createMany({
      data: [
        { key: 'idle', lastAttemptAt: fromNow(-25 * HOUR) },
        { key: 'idle-lock-over', lastAttemptAt: fromNow(-25 * HOUR), lockedUntil: fromNow(-HOUR) },
        { key: 'locked', lastAttemptAt: fromNow(-25 * HOUR), lockedUntil: fromNow(HOUR) },
        { key: 'recent', lastAttemptAt: fromNow(-23 * HOUR) },
      ],
    });

    expect(await cleanup.run()).toMatchObject({ loginThrottles: 2 });

    const left = await prisma.loginThrottle.findMany({ orderBy: { key: 'asc' } });
    expect(left.map((t) => t.key)).toEqual(['locked', 'recent']);
  });
});
