import { ACCOUNT_RULE, IP_RULE, TooManyAttemptsException } from './login-throttle';

describe('ACCOUNT_RULE', () => {
  it('doubles the lock each time, capped at an hour', () => {
    const minutes = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => ACCOUNT_RULE.lockMs(n) / 60_000);
    expect(minutes).toEqual([1, 2, 4, 8, 16, 32, 60, 60]);
  });
});

describe('IP_RULE', () => {
  it('is far looser than the account rule', () => {
    expect(IP_RULE.limit).toBeGreaterThanOrEqual(ACCOUNT_RULE.limit * 10);
  });
});

describe('TooManyAttemptsException', () => {
  it('reports the wait in whole minutes', () => {
    const body = (s: number) =>
      new TooManyAttemptsException(s).getResponse() as { message: string };
    expect(new TooManyAttemptsException(30).getStatus()).toBe(429);
    expect(body(30).message).toContain('1 minute.');
    expect(body(61).message).toContain('2 minutes.');
  });
});
