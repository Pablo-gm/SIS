import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '../src/generated/prisma/client';
import { hashPassword } from '../src/common/password';

/** Creates the first super admin from SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD if it doesn't exist. */
async function main() {
  const email = process.env.SEED_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!email || !password) throw new Error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env');

  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL! }),
  });
  try {
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      console.log(`Super admin ${email} already exists, nothing to do.`);
      return;
    }
    await prisma.user.create({
      data: {
        email,
        firstName: 'Super',
        lastName: 'Admin',
        role: 'SUPER_ADMIN',
        passwordHash: await hashPassword(password),
        // Forces a new password on first login, so the one in .env doesn't stay in use.
        mustChangePassword: true,
      },
    });
    console.log(
      `Created super admin ${email}. You'll be asked to change the password on first login.`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
