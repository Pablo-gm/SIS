import { passwordSchema } from '@sis/shared';
import { generateTemporaryPassword, hashPassword, verifyPassword } from './password';

describe('generateTemporaryPassword', () => {
  it('always satisfies the password rules', () => {
    for (let i = 0; i < 500; i++) {
      expect(passwordSchema.safeParse(generateTemporaryPassword()).success).toBe(true);
    }
  });

  it('respects length and is not repeated', () => {
    const a = generateTemporaryPassword(20);
    expect(a).toHaveLength(20);
    expect(generateTemporaryPassword(20)).not.toBe(a);
  });
});

describe('hashPassword / verifyPassword', () => {
  it('verifies the right password only', async () => {
    const hash = await hashPassword('GoodPassword1');
    expect(await verifyPassword(hash, 'GoodPassword1')).toBe(true);
    expect(await verifyPassword(hash, 'WrongPassword1')).toBe(false);
    expect(await verifyPassword('not-a-hash', 'GoodPassword1')).toBe(false);
  });
});
