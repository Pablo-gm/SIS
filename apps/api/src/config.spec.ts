import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parse } from 'dotenv';
import { validateEnv } from './config';

const example = parse(readFileSync(resolve(__dirname, '../.env.example')));

describe('validateEnv', () => {
  it('refuses the example JWT secret', () => {
    expect(() => validateEnv(example)).toThrow('Replace the example JWT_ACCESS_SECRET');
  });

  it('accepts the example settings with a real secret', () => {
    expect(() => validateEnv({ ...example, JWT_ACCESS_SECRET: 'x'.repeat(48) })).not.toThrow();
  });
});
