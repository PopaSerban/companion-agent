import { createClient } from '@supabase/supabase-js';
import cors from 'cors';
import express, { type Express } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import type { Logger } from 'pino';
import Stripe from 'stripe';
import { requireUser } from './auth/requireUser.ts';
import { Billing } from './billing/billing.ts';
import { billingIsOff, billingRoutes, stripeWebhook } from './billing/routes.ts';
import type { Config } from './config.ts';
import { ImageKitStorage, type FileStorage } from './gallery/fileStorage.ts';
import { galleryRoutes } from './gallery/routes.ts';
import { errorHandler, notFound } from './http/errors.ts';
import { logRequests } from './http/logging.ts';
import { legacyPublicRoutes, legacyUserRoutes } from './legacy.ts';

const limitPerAddress = (minutes: number, limit: number) =>
  rateLimit({
    windowMs: minutes * 60_000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.', code: 'rate_limited' },
  });

/** Outside services that tests replace. */
export type Services = { files: FileStorage; stripe?: Stripe };

export const connectServices = ({ imageKit, stripe }: Config): Services => ({
  files: new ImageKitStorage(imageKit),
  stripe: stripe && new Stripe(stripe.secretKey),
});

/** Builds the app without starting it, so tests can run it on any port. The order below matters. */
export function createApp(config: Config, logger: Logger, { files, stripe }: Services): Express {
  const supabase = createClient(config.supabase.url, config.supabase.serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const app = express();
  app.set('trust proxy', config.trustedProxies);
  app.use(logRequests(logger));
  app.use(helmet());

  app.get('/health', (_req, res) => void res.json({ status: 'ok' }));

  const billing = stripe && config.stripe && new Billing(stripe, supabase, config.stripe, config.webApp);
  if (billing) app.use(stripeWebhook(billing));

  app.use(cors({ origin: config.allowedOrigin === 'any' ? true : config.allowedOrigin, exposedHeaders: ['X-Request-Id'] }));
  app.use(limitPerAddress(15, 1000));
  app.use(express.json());

  app.use(['/api/auth/login', '/api/auth/signup'], limitPerAddress(15, 20));
  app.use(legacyPublicRoutes());

  app.use(requireUser(supabase));
  app.use(galleryRoutes(files, supabase));
  app.use(billing ? billingRoutes(billing) : billingIsOff());
  app.use(legacyUserRoutes());

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
