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
const passwordCheckKey = (userId: string) => `password-check:${userId}`;

@Injectable()
export class LoginThrottleService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Call before checking the password. Throws if the account or IP is locked, otherwise counts
   * the attempt up front so parallel requests can't slip past the limit.
   */
  async beginAttempt(email: string, ip: string | undefined): Promise<void> {
    // IP first: an account's one attempt after a lock shouldn't be used up by a refused address.
    const keys: [string, ThrottleRule][] = [[accountKey(email), ACCOUNT_RULE]];
    if (ip) keys.unshift([ipKey(ip), IP_RULE]);

    const [locked] = await this.prisma.$queryRaw<{ retryAfter: number | null }[]>`
      SELECT CEIL(EXTRACT(EPOCH FROM MAX(locked_until) - ${NOW}))::int AS "retryAfter"
      FROM login_throttles
      WHERE key IN (${Prisma.join(keys.map(([key]) => key))}) AND locked_until > ${NOW}`;
    if (locked?.retryAfter) throw new TooManyAttemptsException(locked.retryAfter);

    for (const [key, rule] of keys) {
      const retryAfter = await this.countAttempt(key, rule);
      if (retryAfter) throw new TooManyAttemptsException(retryAfter);
    }
  }

  /** Same limit as an account's sign-ins, for checking the current password of a signed-in user. */
  async beginPasswordCheck(userId: string): Promise<void> {
    const retryAfter = await this.countAttempt(passwordCheckKey(userId), ACCOUNT_RULE);
    if (retryAfter) throw new TooManyAttemptsException(retryAfter, 'password attempts');
  }

  async clearPasswordChecks(userId: string): Promise<void> {
    await this.prisma.loginThrottle.deleteMany({ where: { key: passwordCheckKey(userId) } });
  }

  /**
   * Counts one attempt. Returns the seconds to wait if it must be refused, or null if it may go
   * ahead. The upsert locks the row until the transaction ends, so parallel attempts take turns.
   */
  private countAttempt(key: string, rule: ThrottleRule): Promise<number | null> {
    const resetFrom =
      rule.resetFrom === 'windowStart'
        ? Prisma.sql`login_throttles.window_started_at`
        : Prisma.sql`login_throttles.last_attempt_at`;
    const isLocked = Prisma.sql`login_throttles.locked_until > ${NOW}`;
    const isStale = Prisma.sql`${resetFrom} < ${NOW} - (${rule.resetMs}::int * interval '1 millisecond')`;

    return this.prisma.$transaction(async (tx) => {
      const [{ attempts, lockedFor }] = await tx.$queryRaw<
        { attempts: number; lockedFor: number | null }[]
      >`
        INSERT INTO login_throttles (key, attempts, last_attempt_at, window_started_at)
        VALUES (${key}, 1, ${NOW}, ${NOW})
        ON CONFLICT (key) DO UPDATE SET
          attempts = CASE
            WHEN ${isLocked} THEN login_throttles.attempts
            WHEN ${isStale} THEN 1
            ELSE login_throttles.attempts + 1 END,
          window_started_at = CASE
            WHEN ${isLocked} THEN login_throttles.window_started_at
            WHEN ${isStale} THEN ${NOW}
            ELSE login_throttles.window_started_at END,
          last_attempt_at = CASE
            WHEN ${isLocked} THEN login_throttles.last_attempt_at ELSE ${NOW} END
        RETURNING attempts, CEIL(EXTRACT(EPOCH FROM locked_until - ${NOW}))::int AS "lockedFor"`;

      if (lockedFor !== null && lockedFor > 0) return lockedFor;
      if (attempts <= rule.limit) return null;

      const lockMs = rule.lockMs(attempts - rule.limit);
      await tx.$executeRaw`
        UPDATE login_throttles
        SET locked_until = ${NOW} + (${lockMs}::int * interval '1 millisecond')
        WHERE key = ${key}`;
      // A lock has just run out: let this one attempt through. The next lock is already in place
      // in case it fails, and success removes it.
      return lockedFor === null ? Math.ceil(lockMs / 1000) : null;
    });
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
