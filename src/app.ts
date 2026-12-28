import { createClient } from '@supabase/supabase-js';
import cors from 'cors';
import express, { type Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import type { Logger } from 'pino';
import { requireUser } from './auth/requireUser.ts';
import type { Config } from './config.ts';
import { ImageKitStorage, type FileStorage } from './gallery/fileStorage.ts';
import { galleryRoutes } from './gallery/routes.ts';
import { errorHandler, notFound } from './http/errors.ts';
import { logRequests } from './http/logging.ts';
import { legacyPublicRoutes, legacyStripeWebhook, legacyUserRoutes } from './legacy.ts';

const limitPerAddress = (minutes: number, limit: number) =>
  rateLimit({
    windowMs: minutes * 60_000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.', code: 'rate_limited' },
  });

/** Outside services that tests replace. */
export type Services = { files: FileStorage };

export const connectServices = (config: Config): Services => ({ files: new ImageKitStorage(config.imageKit) });

/** Builds the app without starting it, so tests can run it on any port. The order below matters. */
export function createApp(config: Config, logger: Logger, services: Services): Express {
  const supabase = createClient(config.supabase.url, config.supabase.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const app = express();
  app.set('trust proxy', config.trustedProxies);
  app.use(logRequests(logger));
  app.use(helmet());

  app.get('/health', (_req, res) => void res.json({ status: 'ok' }));
  app.use(legacyStripeWebhook());

  app.use(cors({ origin: config.allowedOrigin === 'any' ? true : config.allowedOrigin, exposedHeaders: ['X-Request-Id'] }));
  app.use(limitPerAddress(15, 1000));
  app.use(express.json());

  app.use(['/api/auth/login', '/api/auth/signup'], limitPerAddress(15, 20));
  app.use(legacyPublicRoutes());

  app.use(requireUser(supabase));
  app.use(galleryRoutes(services.files, supabase));
  app.use(legacyUserRoutes());

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
