import { z } from 'zod';

/** The value in .env.example. It is public, so anyone could sign tokens with it. */
const EXAMPLE_JWT_SECRET = 'change-me-to-a-long-random-string';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().default(3000),
  DATABASE_URL: z.string().min(1),
  JWT_ACCESS_SECRET: z
    .string()
    .min(32, 'JWT_ACCESS_SECRET must be at least 32 characters')
    .refine((v) => v !== EXAMPLE_JWT_SECRET, 'Replace the example JWT_ACCESS_SECRET with your own'),
  WEB_ORIGIN: z.string().optional(),
  /**
   * Express "trust proxy" setting, needed behind a reverse proxy so sign-in limits see the
   * client's IP and not the proxy's: a hop count ("1"), "loopback", or a list of addresses.
   */
  TRUST_PROXY: z.string().optional(),
});
export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const result = envSchema.safeParse(raw);
  if (!result.success) {
    throw new Error(`Invalid environment variables:\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
