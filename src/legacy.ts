import { createRequire } from 'node:module';
import { Router, type RequestHandler } from 'express';
import type { Batch } from './images/coloringPages.ts';

// The JavaScript routes that are not rewritten yet. A rewritten feature leaves this file.
const require = createRequire(import.meta.url);
const load = require as (path: string) => RequestHandler;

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
      load('../routes/generateWordSearchPuzzlesRoute'),
      load('../routes/generateAPlusContentRoute'),
      load('../routes/dashboard/dashboardRoute'),
    )
    .use('/api/user', load('../routes/user/userProfileRoute'))
    .use(
      '/agent',
      load('../routes/decideOnCategoriesRoute'),
      load('../routes/getNicheDataRoute'),
      load('../routes/suggestNicheAgentRoute'),
    );
}

/** Fills up the balance of an admin. Throws when there are not enough credits. */
export const topUp = (userId: string, amount: number): Promise<unknown> =>
  require('../services/supabase/creditsService').checkCredits({ userId, amount });

/** Adds to the numbers on the dashboard. */
export const countPictures = (userId: string, count: number): Promise<void> =>
  require('../services/supabase/usersService').incrementUserGenerations(userId, count);

/** Adds a batch to the user's history and to the numbers on the dashboard. */
export async function rememberBatch({ userId, folder, scenes, files }: Batch): Promise<void> {
  const history = require('../services/supabase/generationsService');
  await countPictures(userId, files.length);
  await history.upsertGenerationByUserAndFolder({
    userId,
    folderName: folder,
    folderPath: `batch/${folder}`,
    descriptions: scenes,
    imageUrls: files.map(({ url }) => url),
    generationType: 'bookImages',
  });
}
