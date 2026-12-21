import { config } from 'dotenv';
import { resolve } from 'node:path';

config({ path: resolve(__dirname, '../.env'), quiet: true });
const testUrl = process.env.TEST_DATABASE_URL;
if (!testUrl) throw new Error('TEST_DATABASE_URL is not set in apps/api/.env');
// The e2e suite deletes all users, so never let it point at the dev database.
if (!/test/i.test(new URL(testUrl).pathname)) {
  throw new Error('TEST_DATABASE_URL must be a separate database whose name contains "test"');
}
process.env.DATABASE_URL = testUrl;
process.env.NODE_ENV = 'test';
