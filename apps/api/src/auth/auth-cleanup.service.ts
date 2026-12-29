import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { REFRESH_TOKEN_TTL_MS } from './auth.service';
import { ACCOUNT_RULE } from './login-throttle';

const INTERVAL_MS = 60 * 60 * 1000;

/** Deletes sessions, refresh tokens and sign-in counters that no longer have any effect. */
@Injectable()
export class AuthCleanupService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(AuthCleanupService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onApplicationBootstrap() {
    this.timer = setInterval(() => void this.runSafely(), INTERVAL_MS);
    this.timer.unref();
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  /** Safe to run on several API instances at once. */
  async run(now = new Date()) {
    // Expired tokens are kept for one more lifetime: AuthService.rotate looks at when a session's
    // other tokens were used to recognise theft, so they must outlast any token still valid.
    const tokenCutoff = new Date(now.getTime() - REFRESH_TOKEN_TTL_MS);
    const sessions = await this.prisma.session.deleteMany({
      where: { refreshTokens: { none: { expiresAt: { gte: tokenCutoff } } } },
    });
    const refreshTokens = await this.prisma.refreshToken.deleteMany({
      where: { expiresAt: { lt: tokenCutoff } },
    });
    // After the longest reset period the count would start over anyway.
    const loginThrottles = await this.prisma.loginThrottle.deleteMany({
      where: {
        lastAttemptAt: { lt: new Date(now.getTime() - ACCOUNT_RULE.resetMs) },
        OR: [{ lockedUntil: null }, { lockedUntil: { lt: now } }],
      },
    });
    return {
      sessions: sessions.count,
      refreshTokens: refreshTokens.count,
      loginThrottles: loginThrottles.count,
    };
  }

  /** A failed run is only logged; the next one picks up what it left. */
  private async runSafely() {
    try {
      const { sessions, refreshTokens, loginThrottles } = await this.run();
      if (sessions + refreshTokens + loginThrottles > 0) {
        this.logger.log(
          `Deleted ${sessions} sessions, ${refreshTokens} other refresh tokens and ${loginThrottles} sign-in counters`,
        );
      }
    } catch (error) {
      this.logger.error('Cleanup failed', error instanceof Error ? error.stack : String(error));
    }
  }
}
