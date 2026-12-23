import { HttpException, HttpStatus } from '@nestjs/common';

export interface ThrottleRule {
  /** Attempts allowed before locking. */
  limit: number;
  /** The counter starts over after this long, measured as `resetFrom` says. */
  resetMs: number;
  /** Count `resetMs` from the latest attempt (idle time) or from the first one (a fixed window). */
  resetFrom: 'lastAttempt' | 'windowStart';
  /** How long to lock for, given how many attempts went over the limit (1 for the first). */
  lockMs: (excess: number) => number;
}

const MINUTE = 60_000;

/**
 * Per account: 5 attempts, then a lock that doubles each time (1, 2, 4 … up to 60 minutes).
 * When a lock runs out, one more attempt is allowed before the next lock.
 * A successful sign-in clears it, and so does an admin resetting the password.
 */
export const ACCOUNT_RULE: ThrottleRule = {
  limit: 5,
  resetMs: 24 * 60 * MINUTE,
  resetFrom: 'lastAttempt',
  lockMs: (excess) => Math.min(MINUTE * 2 ** (excess - 1), 60 * MINUTE),
};

/**
 * Per IP address: only failed attempts count, so a school network where hundreds of people
 * sign in from one address isn't locked. Stops one machine guessing across many accounts.
 */
export const IP_RULE: ThrottleRule = {
  limit: 50,
  resetMs: 15 * MINUTE,
  resetFrom: 'windowStart',
  lockMs: () => 15 * MINUTE,
};

export class TooManyAttemptsException extends HttpException {
  constructor(
    public readonly retryAfterSeconds: number,
    what = 'sign-in attempts',
  ) {
    const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
    super(
      {
        statusCode: HttpStatus.TOO_MANY_REQUESTS,
        message: `Too many ${what}. Try again in ${minutes} minute${minutes === 1 ? '' : 's'}.`,
        code: 'TOO_MANY_ATTEMPTS',
        retryAfterSeconds,
      },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }
}
