import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { AuthResponse, ChangePasswordInput, LoginInput } from '@sis/shared';
import { PrismaService } from '../prisma/prisma.service';
import { AccessTokenPayload, AuthUser, authUserSelect } from '../common/auth-user';
import { hashPassword, verifyPassword } from '../common/password';
import { toUserSummary } from '../users/user.mapper';

export const REFRESH_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;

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
  ) {}

  async login({ email, password }: LoginInput): Promise<IssuedTokens> {
    const user = await this.prisma.user.findUnique({ where: { email } });
    const valid = await verifyPassword(user?.passwordHash ?? (await this.dummyHash), password);
    if (!user || !valid || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Invalid email or password');
    }
    const { passwordHash: _omit, ...rest } = user;
    return this.issueTokens(rest);
  }

  /** Rotates a refresh token: the old one is revoked and a new pair is issued. */
  async refresh(rawToken: string | undefined): Promise<IssuedTokens> {
    const record = await this.findRefreshToken(rawToken);
    if (!record) throw new UnauthorizedException('Invalid refresh token');

    if (record.revokedAt) {
      // A revoked token being reused suggests it was stolen: end every session for this user.
      await this.revokeAllSessions(record.userId);
      throw new UnauthorizedException('Invalid refresh token');
    }
    if (record.expiresAt < new Date()) throw new UnauthorizedException('Session expired');

    const user = await this.prisma.user.findUnique({
      where: { id: record.userId },
      select: authUserSelect,
    });
    if (!user || user.status !== 'ACTIVE') throw new UnauthorizedException('Account unavailable');

    await this.prisma.refreshToken.update({
      where: { id: record.id },
      data: { revokedAt: new Date() },
    });
    return this.issueTokens(user);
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
    const { passwordHash } = await this.prisma.user.findUniqueOrThrow({
      where: { id: user.id },
      select: { passwordHash: true },
    });
    if (!(await verifyPassword(passwordHash, input.currentPassword))) {
      throw new UnauthorizedException('Current password is incorrect');
    }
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

    return { accessToken, refreshToken: `${record.id}.${secret}`, user: toUserSummary(user) };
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
