import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { AuthResponse, ChangePasswordInput, LoginInput } from '@sis/shared';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AccessTokenPayload, AuthUser, authUserSelect } from '../common/auth-user';
import { hashPassword, verifyPassword } from '../common/password';
import { toUserSummary } from '../users/user.mapper';
import { LoginThrottleService } from './login-throttle.service';

export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/**
 * A token rotated less than this long ago is still accepted. Two tabs (or a double request)
 * refreshing at the same moment both send the same cookie; only reuse after this window is
 * treated as theft.
 */
export const REFRESH_REUSE_GRACE_MS = 10_000;

export interface IssuedTokens extends AuthResponse {
  refreshToken: string;
}

const sha256 = (value: string) => createHash('sha256').update(value).digest();

@Injectable()
export class AuthService {
  /** Compared against when the email is unknown, so response time doesn't reveal which emails exist. */
  private readonly dummyHash = hashPassword(randomBytes(16).toString('hex'));

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly throttle: LoginThrottleService,
  ) {}

  async login({ email, password }: LoginInput, ip?: string): Promise<IssuedTokens> {
    // Throws 429 while locked; otherwise this attempt is already counted.
    await this.throttle.beginAttempt(email, ip);

    const user = await this.prisma.user.findUnique({ where: { email } });
    const valid = await verifyPassword(user?.passwordHash ?? (await this.dummyHash), password);
    if (!user || !valid || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Invalid email or password');
    }
    await this.throttle.recordSuccess(email, ip);
    return this.startSession(user.id, user.passwordHash);
  }

  /** Exchanges a refresh token for a new pair in the same session. */
  async refresh(rawToken: string | undefined): Promise<IssuedTokens> {
    const found = await this.findRefreshToken(rawToken);
    if (!found) throw new UnauthorizedException('Invalid refresh token');

    const result = await this.prisma.$transaction((tx) => this.rotate(tx, found));
    if (result === 'stolen') await this.revokeAllSessions(found.session.userId);
    if (typeof result === 'string') throw new UnauthorizedException('Session ended');
    return this.withAccessToken(result.user, found.sessionId, result.refreshToken);
  }

  private async rotate(
    tx: Prisma.TransactionClient,
    { id, sessionId }: { id: string; sessionId: string },
  ): Promise<{ user: AuthUser; refreshToken: string } | 'ended' | 'stolen'> {
    // Holding the session row makes refreshes of it take turns, and a sign-out or password reset
    // happens either before this check or after the new token exists. Neither can be missed.
    await tx.$queryRaw`SELECT id FROM sessions WHERE id = ${sessionId}::uuid FOR NO KEY UPDATE`;
    const token = await tx.refreshToken.findUnique({
      where: { id },
      include: { session: { include: { user: { select: authUserSelect } } } },
    });
    const now = new Date();
    if (!token || token.session.revokedAt || token.expiresAt < now) return 'ended';
    const { user } = token.session;
    if (user.status !== 'ACTIVE') return 'ended';

    if (token.rotatedAt) {
      // Replaced without ever being used, so nobody should have it.
      if (!token.replacedById) return 'stolen';
      if (now.getTime() - token.rotatedAt.getTime() <= REFRESH_REUSE_GRACE_MS) {
        return { user, refreshToken: (await this.createRefreshToken(tx, sessionId)).value };
      }
      const usedSince = await tx.refreshToken.count({
        where: { sessionId, rotatedAt: { gt: token.rotatedAt } },
      });
      if (usedSince > 0) return 'stolen';
      // Nothing newer was ever used: most likely the browser lost the connection before it got
      // the new token. Replace the unused one; if it does turn up later, that is theft.
      await tx.refreshToken.updateMany({
        where: { sessionId, rotatedAt: null },
        data: { rotatedAt: now },
      });
    }

    const next = await this.createRefreshToken(tx, sessionId);
    await tx.refreshToken.update({
      where: { id },
      data: { rotatedAt: now, replacedById: next.id },
    });
    return { user, refreshToken: next.value };
  }

  /** Ends the session the token belongs to, even if the token itself was already rotated. */
  async logout(rawToken: string | undefined): Promise<void> {
    const token = await this.findRefreshToken(rawToken);
    if (!token) return;
    await this.prisma.session.updateMany({
      where: { id: token.sessionId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  async changePassword(user: AuthUser, input: ChangePasswordInput): Promise<IssuedTokens> {
    // Throws 429 while locked; otherwise this attempt is already counted.
    await this.throttle.beginPasswordCheck(user.id);
    const { passwordHash } = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { passwordHash: true },
    });
    if (!(await verifyPassword(passwordHash, input.currentPassword))) {
      // Not a 401: the session is fine, and the web client would refresh it and send this again.
      throw new BadRequestException('Current password is incorrect');
    }
    await this.throttle.clearPasswordChecks(user.id);
    const newHash = await hashPassword(input.newPassword);
    const { count } = await this.prisma.user.updateMany({
      // Only if the password is still the one just checked, so an admin's reset isn't overwritten.
      where: { id: user.id, passwordHash },
      data: { passwordHash: newHash, mustChangePassword: false },
    });
    if (count === 0) throw new BadRequestException('Current password is incorrect');
    await this.revokeAllSessions(user.id);
    return this.startSession(user.id, newHash);
  }

  revokeAllSessions(userId: string) {
    return this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  /** Starts a session, provided `passwordHash` is still the user's password. */
  private async startSession(userId: string, passwordHash: string): Promise<IssuedTokens> {
    const { user, sessionId, refreshToken } = await this.prisma.$transaction(async (tx) => {
      // The row lock keeps a password reset from slipping in between this check and the new
      // session, which its revokeAllSessions would then miss.
      const [current] = await tx.$queryRaw<{ id: string }[]>`
        SELECT id FROM users
        WHERE id = ${userId}::uuid AND "passwordHash" = ${passwordHash} AND status = 'ACTIVE'
        FOR SHARE`;
      if (!current) throw new UnauthorizedException('Invalid email or password');
      const session = await tx.session.create({
        data: { userId },
        include: { user: { select: authUserSelect } },
      });
      const { value } = await this.createRefreshToken(tx, session.id);
      return { user: session.user, sessionId: session.id, refreshToken: value };
    });
    return this.withAccessToken(user, sessionId, refreshToken);
  }

  private async createRefreshToken(tx: Prisma.TransactionClient, sessionId: string) {
    const secret = randomBytes(32).toString('base64url');
    const { id } = await tx.refreshToken.create({
      data: {
        sessionId,
        tokenHash: sha256(secret).toString('hex'),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      },
    });
    return { id, value: `${id}.${secret}` };
  }

  private async withAccessToken(
    user: AuthUser,
    sessionId: string,
    refreshToken: string,
  ): Promise<IssuedTokens> {
    const payload: AccessTokenPayload = { sub: user.id, sid: sessionId };
    return {
      accessToken: await this.jwt.signAsync(payload),
      refreshToken,
      user: toUserSummary(user),
    };
  }

  /** Token format is `<record id>.<secret>`; only the secret's SHA-256 is stored. */
  private async findRefreshToken(rawToken: string | undefined) {
    const [id, secret] = rawToken?.split('.') ?? [];
    if (!id || !secret || !/^[0-9a-f-]{36}$/i.test(id)) return null;
    const record = await this.prisma.refreshToken.findUnique({
      where: { id },
      include: { session: { select: { userId: true } } },
    });
    if (!record) return null;
    const expected = Buffer.from(record.tokenHash, 'hex');
    const actual = sha256(secret);
    return expected.length === actual.length && timingSafeEqual(expected, actual) ? record : null;
  }
}
