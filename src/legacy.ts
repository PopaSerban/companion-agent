import { createRequire } from 'node:module';
import { Router, type RequestHandler } from 'express';

// The JavaScript routes that are not rewritten yet. A rewritten feature leaves this file.
const load = createRequire(import.meta.url) as (path: string) => RequestHandler;

/** Reads the raw body to check Stripe's signature, so it must come before any body parser. */
export function legacyStripeWebhook(): Router {
  return Router().use('/webhook/stripe', load('../routes/billing/stripeWebhookRoute'));
}

export function legacyPublicRoutes(): Router {
  return Router().use(
    '/api/auth',
    load('../routes/auth/authRoute'),
    load('../routes/auth/recoverRoute'),
    load('../routes/auth/logoutRoute'),
  );
}

export function legacyUserRoutes(): Router {
  return Router()
    .use(
      '/api',
      load('../routes/kdp/generateKdpCoverRoute'),
      load('../routes/kdp/generateFalBookCoverRoute'),
      load('../routes/generateBookImageRoute'),
      load('../routes/generateBatchImagesRoute'),
      load('../routes/kbiBatchGeneratorRoute'),
      load('../routes/nanoBananaEditRoute'),
      load('../routes/generateWordSearchPuzzlesRoute'),
      load('../routes/generateAPlusContentRoute'),
      load('../routes/storage/storageRoute'),
      load('../routes/dashboard/dashboardRoute'),
      load('../routes/projects/projectsRoute'),
      load('../routes/images/imagesRoute'),
    )
    .use('/api/user', load('../routes/user/userProfileRoute'))
    .use(
      '/agent',
      load('../routes/decideOnCategoriesRoute'),
      load('../routes/getNicheDataRoute'),
      load('../routes/suggestNicheAgentRoute'),
    )
    .use('/billing', load('../routes/billing/billingRoute'));
}
