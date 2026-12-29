import { createClient } from '@supabase/supabase-js';
import cors from 'cors';
import express, { type Express, type Request } from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import type { Logger } from 'pino';
import Stripe from 'stripe';
import { connectClaudeApi, createClaudeClient } from '../book-agent/src/claude-api.ts';
import { balanceIn } from './account/balance.ts';
import { History } from './account/history.ts';
import { Profiles } from './account/profiles.ts';
import { accountRoutes } from './account/routes.ts';
import { requireUser, userOf } from './auth/requireUser.ts';
import { authRoutes } from './auth/routes.ts';
import { SupabaseAuth } from './auth/supabaseAuth.ts';
import { Billing } from './billing/billing.ts';
import { billingIsOff, billingRoutes, stripeWebhook } from './billing/routes.ts';
import type { Config } from './config.ts';
// Off for now: the model needs up to 9 GB of memory for each picture. The editor uses a model at fal.ai instead.
// To turn it on again, bring back every line about `cutout` and `subjects` in this file.
// import { cutoutRoutes } from './cutout/routes.ts';
// import { LocalSubjectFinder, type SubjectFinder } from './cutout/subjectFinder.ts';
import { ImageKitStorage, type FileStorage } from './gallery/fileStorage.ts';
import { galleryRoutes } from './gallery/routes.ts';
import { errorHandler, notFound } from './http/errors.ts';
import { logRequests } from './http/logging.ts';
import { COLORING_PAGES, coloringPagesHandler } from './images/coloringPages.ts';
import { FalImageModel, type ImageModel } from './images/imageModel.ts';
import { COVER_FRONT, coverFrontRecipe } from './images/coverFronts.ts';
import { A_PLUS_CONTENT, BACKGROUND_REMOVAL, IMAGE_EDIT, aPlusRecipe, backgroundRecipe, editRecipe } from './images/recipes.ts';
import { imageRoutes } from './images/routes.ts';
import { singlePictureHandler, type PictureRecipe } from './images/singlePicture.ts';
import { SupabaseJobStore } from './jobs/jobStore.ts';
import { Queue } from './jobs/queue.ts';
import { jobRoutes } from './jobs/routes.ts';
import { Worker } from './jobs/worker.ts';
import { AmazonShop, type BookShop } from './research/bookShop.ts';
import { openWithPuppeteer } from './research/browser.ts';
import { NICHE_IDEAS, researchHandlers } from './research/research.ts';
import { researchRoutes } from './research/routes.ts';
import { OpenAiTextModel, type TextModel } from './text/textModel.ts';
import { wordRoutes } from './words/routes.ts';
import { THEMED_LISTS, themedListsHandler, type ConnectClaude } from './words/themedLists.ts';
import { WORD_LIST, wordListHandler } from './words/wordList.ts';

type Who = (req: Request) => string;

const limitRequests = (minutes: number, limit: number, who?: Who) =>
  rateLimit({
    // Without a name, requests are counted by address.
    ...(who && { keyGenerator: who }),
    windowMs: minutes * 60_000,
    limit,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests, please try again later.', code: 'rate_limited' },
  });

const limitPerAddress = (minutes: number, limit: number) => limitRequests(minutes, limit);
/** Only after `requireUser`. */
const limitPerUser = (minutes: number, limit: number) => limitRequests(minutes, limit, (req) => userOf(req).id);

/** Outside services and heavy models that tests replace. */
export type Services = { files: FileStorage; text: TextModel; images: ImageModel; shop: BookShop; /* subjects: SubjectFinder; */ claude?: ConnectClaude; stripe?: Stripe };

function connectClaude(apiKey: string): ConnectClaude {
  const client = createClaudeClient(apiKey);
  return (signal) => connectClaudeApi(client, signal);
}

export const connectServices = ({ imageKit, openAi, claudeKey, falKey, stripe }: Config): Services => ({
  files: new ImageKitStorage(imageKit),
  text: new OpenAiTextModel(openAi),
  images: new FalImageModel(falKey),
  shop: new AmazonShop(openWithPuppeteer),
  // subjects: new LocalSubjectFinder(),
  claude: claudeKey ? connectClaude(claudeKey) : undefined,
  stripe: stripe && new Stripe(stripe.secretKey),
});

const connectSupabase = ({ supabase }: Config) =>
  createClient(supabase.url, supabase.serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });

/** Do the slow work that the routes hand in. */
export function createWorkers(config: Config, logger: Logger, { files, text, images, shop, claude }: Services): Worker[] {
  const supabase = connectSupabase(config);
  const history = new History(supabase);
  const count = history.count.bind(history);
  const onePicture = <Request>(recipe: PictureRecipe<Request>) => singlePictureHandler(recipe, images, files, count, logger);
  const { [NICHE_IDEAS]: ideas, ...amazonWork } = researchHandlers(text, shop, count, logger);
  const handlers = {
    [COLORING_PAGES]: coloringPagesHandler(text, images, files, (batch) => history.rememberBatch(batch), logger),
    [IMAGE_EDIT]: onePicture(editRecipe),
    [BACKGROUND_REMOVAL]: onePicture(backgroundRecipe),
    [COVER_FRONT]: onePicture(coverFrontRecipe),
    [A_PLUS_CONTENT]: onePicture(aPlusRecipe),
    [WORD_LIST]: wordListHandler(text, count, logger),
    ...(claude && { [THEMED_LISTS]: themedListsHandler(claude, count, logger) }),
    [NICHE_IDEAS]: ideas,
  };
  const store = new SupabaseJobStore(supabase);
  // Amazon pages come slowly, one at a time. With places of its own, this work cannot hold up the pictures.
  return [new Worker(store, handlers, logger), new Worker(store, amazonWork, logger, { concurrency: 1 })];
}

/** Builds the app without starting it, so tests can run it on any port. The order below matters. */
export function createApp(config: Config, logger: Logger, { files, images, /* subjects, */ claude, stripe }: Services): Express {
  const supabase = connectSupabase(config);
  const profiles = new Profiles(supabase);
  const auth = new SupabaseAuth({ ...config.supabase, resetPage: config.resetPage });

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
  app.use('/api/auth/recover', limitPerAddress(15, 5));
  app.use(authRoutes(auth, supabase, profiles));

  app.use(requireUser(supabase));
  // Saving is free, so this keeps one user from filling the storage. Only POST: the same path also lists the gallery.
  app.post('/api/images', limitPerUser(15, 60));
  // A failed order gives its credits back although Claude was paid, so nobody may repeat it all day.
  app.post('/api/word-lists', limitPerUser(60, 10));
  // app.use('/api/images/subject-mask', limitPerUser(15, 30));
  app.use(accountRoutes(profiles, auth));
  app.use(galleryRoutes(files, supabase));
  // app.use(cutoutRoutes(subjects));
  const queue = new Queue(supabase, balanceIn(supabase));
  app.use(jobRoutes(queue));
  app.use(imageRoutes(queue, images));
  app.use(wordRoutes(queue, claude !== undefined));
  app.use(researchRoutes(queue));
  app.use(billing ? billingRoutes(billing) : billingIsOff());

  app.use(notFound);
  app.use(errorHandler);
  return app;
}
