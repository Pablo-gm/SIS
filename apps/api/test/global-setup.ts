import { execSync } from 'node:child_process';
import { resolve } from 'node:path';

/** Applies pending migrations to the test database (non-destructive; tests clear their own data). */
export default function globalSetup() {
  require('./set-env');
  execSync('pnpm exec prisma migrate deploy', {
    cwd: resolve(__dirname, '..'),
    env: process.env,
    stdio: 'inherit',
  });
}
