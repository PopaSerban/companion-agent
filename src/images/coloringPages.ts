import pLimit from 'p-limit';
import type { Logger } from 'pino';
import { z } from 'zod';
import type { FileStorage, UploadedFile } from '../gallery/fileStorage.ts';
import { rootFolder, toFolderName } from '../gallery/paths.ts';
import { HttpError } from '../http/errors.ts';
import type { Handler } from '../jobs/worker.ts';
import type { Artist } from './artist.ts';
import { toPrintPage } from './printPage.ts';

export const COLORING_PAGES = 'coloring_pages';

export const ColoringPages = z.object({
  description: z.string().trim().min(1).max(4000),
  folder: z.string().default('coloring pages').transform(toFolderName),
  count: z.number().int().min(1).max(100).default(60),
  category: z.union([z.literal(0), z.literal(1), z.literal(2)]),
});

export type ColoringPagesResult = { folder: string; failed: number; files: UploadedFile[] };
export type Batch = { userId: string; folder: string; ideas: string[]; files: UploadedFile[] };

/** One picture needs about 70 MB while it is enlarged, so this limit is for the whole server. */
const PICTURES_AT_ONCE = 8;

/** Draws the pages of one job. Each finished page costs one credit. */
export function coloringPagesHandler(
  artist: Artist,
  files: FileStorage,
  remember: (batch: Batch) => Promise<void>,
  logger: Logger,
): Handler {
  const limit = pLimit(PICTURES_AT_ONCE);

  return async (job, signal) => {
    const { description, folder, count, category } = ColoringPages.parse(job.request);
    const path = `/${rootFolder(job.owner_id)}/batch/${folder}`;
    const ideas = await artist.thinkOfPages(description, count, category);

    const drawPage = async (idea: string, index: number) => {
      signal.throwIfAborted();
      const page = await toPrintPage(await artist.draw(idea, category));
      return files.upload(path, `page_${index + 1}.png`, page, ['drawing']);
    };
    const pages = await Promise.allSettled(ideas.map((idea, index) => limit(() => drawPage(idea, index))));
    signal.throwIfAborted();

    const done = pages.flatMap((page, index) => (page.status === 'fulfilled' ? [{ idea: ideas[index]!, file: page.value }] : []));
    for (const page of pages) {
      if (page.status === 'rejected') logger.warn({ err: page.reason, job: job.id }, 'could not draw a page');
    }
    if (done.length === 0) throw new HttpError(502, 'generation_failed', 'We could not draw any page. Your credits are back.');

    const batch = { userId: job.owner_id, folder, ideas: done.map(({ idea }) => idea), files: done.map(({ file }) => file) };
    await remember(batch).catch((error: unknown) => logger.warn({ err: error, job: job.id }, 'could not save the history'));

    const result: ColoringPagesResult = { folder, failed: pages.length - done.length, files: batch.files };
    return { result, creditsUsed: done.length };
  };
}
