import type { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import cookieParser from 'cookie-parser';
import type { Env } from './config';

/** Shared by main.ts and the e2e tests so both run the same app configuration. */
export function configureApp(app: INestApplication): void {
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  app.setGlobalPrefix('api');
  const trustProxy = config.get('TRUST_PROXY', { infer: true });
  if (trustProxy) {
    const value = /^\d+$/.test(trustProxy) ? Number(trustProxy) : trustProxy;
    app.getHttpAdapter().getInstance().set('trust proxy', value);
  }
  app.use(cookieParser());
  const origin = config.get('WEB_ORIGIN', { infer: true });
  if (origin) app.enableCors({ origin, credentials: true });
  app.enableShutdownHooks();
}
