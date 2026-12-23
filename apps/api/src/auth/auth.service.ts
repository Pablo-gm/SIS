import { BadRequestException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { AuthResponse, ChangePasswordInput, LoginInput } from '@sis/shared';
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
  /** Id of the stored refresh token record. */
  tokenId: string;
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
    const { passwordHash: _omit, ...rest } = user;
    return this.issueTokens(rest);
  }

  /** Rotates a refresh token: the old one is revoked and a new pair is issued. */
  async refresh(rawToken: string | undefined): Promise<IssuedTokens> {
    const record = await this.findRefreshToken(rawToken);
    if (!record) throw new UnauthorizedException('Invalid refresh token');

    if (record.revokedAt && !(await this.isConcurrentRotation(record))) {
      if (record.replacedById) {
        // A rotated-out token used again later suggests it was stolen: end every session.
        await this.revokeAllSessions(record.userId);
      }
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (record.expiresAt < new Date()) throw new UnauthorizedException('Session expired');

    const user = await this.prisma.user.findUnique({
      where: { id: record.userId },
      select: authUserSelect,
    });
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException('Account unavailable');

    const issued = await this.issueTokens(user);
    if (!record.revokedAt) {
      await this.prisma.refreshToken.update({
        where: { id: record.id },
        data: { revokedAt: new Date(), replacedById: issued.tokenId },
      });
    }
    return issued;
  }

  /**
   * True when the token was rotated moments ago and its session is still alive: another
   * request with the same cookie won the race, so this one gets a fresh pair too.
   */
  private async isConcurrentRotation(record: {
    revokedAt: Date | null;
    replacedById: string | null;
  }): Promise<boolean> {
    if (!record.revokedAt || !record.replacedById) return false;
    if (Date.now() - record.revokedAt.getTime() > REFRESH_REUSE_GRACE_MS) return false;
    const replacement = await this.prisma.refreshToken.findUnique({
      where: { id: record.replacedById },
      select: { revokedAt: true, replacedById: true },
    });
    // If the replacement was revoked outright (logout, password change), the session is over.
    return !!replacement && (!replacement.revokedAt || !!replacement.replacedById);
  }

  async logout(rawToken: string | undefined): Promise<void> {
    const record = await this.findRefreshToken(rawToken);
    if (record && !record.revokedAt) {
      await this.prisma.refreshToken.update({
        where: { id: record.id },
        data: { revokedAt: new Date() },
      });
    }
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
    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(input.newPassword), mustChangePassword: false },
      select: authUserSelect,
    });
    await this.revokeAllSessions(user.id);
    return this.issueTokens(updated);
  }

  revokeAllSessions(userId: string) {
    return this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private async issueTokens(user: AuthUser): Promise<IssuedTokens> {
    const payload: AccessTokenPayload = { sub: user.id, role: user.role };
    const accessToken = await this.jwt.signAsync(payload);

    const secret = randomBytes(32).toString('base64url');
    const record = await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash: sha256(secret).toString('hex'),
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      },
    });

    return {
      accessToken,
      refreshToken: `${record.id}.${secret}`,
      tokenId: record.id,
      user: toUserSummary(user),
    };
  }

  /** Token format is `<record id>.<secret>`; only the secret's SHA-256 is stored. */
  private async findRefreshToken(rawToken: string | undefined) {
    const [id, secret] = rawToken?.split('.') ?? [];
    if (!id || !secret || !/^[0-9a-f-]{36}$/i.test(id)) return null;
    const record = await this.prisma.refreshToken.findUnique({ where: { id } });
    if (!record) return null;
    const expected = Buffer.from(record.tokenHash, 'hex');
    const actual = sha256(secret);
    return expected.length === actual.length && timingSafeEqual(expected, actual) ? record : null;
  }
}
