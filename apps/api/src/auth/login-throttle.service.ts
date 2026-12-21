import { Injectable } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import {
  ACCOUNT_RULE,
  IP_RULE,
  type ThrottleRule,
  TooManyAttemptsException,
} from './login-throttle';

// Columns are `timestamp without time zone` holding UTC, like everything Prisma writes.
const NOW = Prisma.sql`timezone('UTC', now())`;

const accountKey = (email: string) => `account:${email}`;
const ipKey = (ip: string) => `ip:${ip}`;

@Injectable()
export class LoginThrottleService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Call before checking the password. Throws if the account or IP is locked, otherwise counts
   * the attempt up front so parallel requests can't slip past the limit.
   */
  async beginAttempt(email: string, ip: string | undefined): Promise<void> {
    const keys: [string, ThrottleRule][] = [[accountKey(email), ACCOUNT_RULE]];
    if (ip) keys.push([ipKey(ip), IP_RULE]);

    const [locked] = await this.prisma.$queryRaw<{ retryAfter: number | null }[]>`
      SELECT CEIL(EXTRACT(EPOCH FROM MAX(locked_until) - ${NOW}))::int AS "retryAfter"
      FROM login_throttles
      WHERE key IN (${Prisma.join(keys.map(([key]) => key))}) AND locked_until > ${NOW}`;
    if (locked?.retryAfter) throw new TooManyAttemptsException(locked.retryAfter);

    for (const [key, rule] of keys) {
      const [{ attempts }] = await this.prisma.$queryRaw<{ attempts: number }[]>`
        INSERT INTO login_throttles (key, attempts, last_attempt_at)
        VALUES (${key}, 1, ${NOW})
        ON CONFLICT (key) DO UPDATE SET
          attempts = CASE
            WHEN login_throttles.last_attempt_at < ${NOW} - (${rule.idleResetMs}::int * interval '1 millisecond')
            THEN 1 ELSE login_throttles.attempts + 1 END,
          last_attempt_at = ${NOW}
        RETURNING attempts`;

      if (attempts > rule.limit) {
        const lockMs = rule.lockMs(attempts - rule.limit);
        await this.prisma.$executeRaw`
          UPDATE login_throttles
          SET locked_until = ${NOW} + (${lockMs}::int * interval '1 millisecond')
          WHERE key = ${key}`;
        throw new TooManyAttemptsException(Math.ceil(lockMs / 1000));
      }
    }
  }

  /** The password was right: clear the account counter and un-count the attempt for the IP. */
  async recordSuccess(email: string, ip: string | undefined): Promise<void> {
    await this.clearAccount(email);
    if (ip) {
      await this.prisma.$executeRaw`
        UPDATE login_throttles SET attempts = GREATEST(attempts - 1, 0) WHERE key = ${ipKey(ip)}`;
    }
  }

  /** Lifts an account lock, e.g. when an admin resets the password. */
  async clearAccount(email: string): Promise<void> {
    await this.prisma.loginThrottle.deleteMany({ where: { key: accountKey(email) } });
  }
}
