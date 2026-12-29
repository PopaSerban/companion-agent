import { setTimeout as sleep } from 'node:timers/promises';
import pLimit from 'p-limit';
import type { Logger } from 'pino';
import { z } from 'zod';
import type { FileStorage } from '../gallery/fileStorage.ts';
import { rootFolder, toFolderName } from '../gallery/paths.ts';
import { HttpError } from '../http/errors.ts';
import type { Handler } from '../jobs/worker.ts';
import type { TextModel } from '../text/textModel.ts';
import { BOOK_SIZES } from './bookSizes.ts';
import { findProblems } from './drawingCheck.ts';
import { coloringPageOrder, type ImageModel } from './imageModel.ts';
import { toPrintPage } from './printPage.ts';
import { STYLE_NAMES, drawingPrompt } from './prompts.ts';
import { writeScenes, writeThemedScenes } from './sceneWriter.ts';

export const COLORING_PAGES = 'coloring_pages';

/** Below the 64 KB that the database allows for a request. */
const LARGEST_THEMES = 50_000;
const Theme = z.object({ title: z.string().trim().min(1).max(100), words: z.array(z.string().trim().min(1).max(40)).max(60).default([]) });

export const ColoringPages = z.object({
  description: z.string().trim().min(1).max(4000),
  // Each page repeats the folder in its link, and the database refuses a result over 64 KB.
  folder: z.string().max(60).default('coloring pages').transform(toFolderName),
  count: z.number().int().min(1).max(100).default(60),
  category: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  /** Gives all pages one look. The first good drawing becomes the reference for the others. */
  style: z.enum(STYLE_NAMES).optional(),
  /** Fills a whole page of this book, with bleed. Without it, a drawing gets a letter page with a margin. */
  fills: z.enum(BOOK_SIZES).optional(),
  /** One drawing for each, in this order, for example the puzzles of a book. Replaces the count. */
  themes: z.array(Theme).min(1).max(100)
    .refine((themes) => Buffer.byteLength(JSON.stringify(themes)) <= LARGEST_THEMES, 'These are too many words. Send fewer for each theme.')
    .optional(),
}).transform((order) => ({ ...order, count: order.themes?.length ?? order.count }));

const Page = z.object({ page: z.number(), fileId: z.string(), url: z.string(), problems: z.array(z.string()).optional() });
type Page = z.infer<typeof Page>;
/** While the job runs, `files` and `failed` count what is finished so far. */
export type ColoringPagesResult = { folder: string; total: number; failed: number; files: Page[] };
export type Batch = { userId: string; folder: string; scenes: string[]; files: { fileId: string; url: string }[] };

/** What a server that takes the job over needs, so that nothing is paid twice. Orders are by page. */
const Resume = z.object({ scenes: z.array(z.string()).min(1), failed: z.array(z.number()), orders: z.record(z.string()), reference: z.string().optional() });
const Progress = z.object({ files: z.array(Page), resume: Resume });

/** One picture needs about 70 MB while it is enlarged, so this limit is for the whole server. */
const PICTURES_AT_ONCE = 8;
/** Each one can cost money, so a page is drawn again only once. */
const DRAWINGS_PER_PAGE = 2;
const UPLOAD_TRIES = 3;
/** How many pages may be drawn one by one to find a reference for the others. */
const REFERENCE_TRIES = 3;
/** Below the 64 KB of the database, which adds some spaces. */
const LARGEST_PROGRESS = 60_000;

/** Draws the pages of one job. Each finished page costs one credit. */
export function coloringPagesHandler(
  text: TextModel,
  model: ImageModel,
  files: FileStorage,
  remember: (batch: Batch) => Promise<void>,
  logger: Logger,
): Handler {
  const limit = pLimit(PICTURES_AT_ONCE);

  return async (job, signal, report) => {
    const { description, folder, count, category, style, fills, themes } = ColoringPages.parse(job.request);
    const path = `/${rootFolder(job.owner_id)}/batch/${folder}`;

    const earlier = Progress.safeParse(job.result).data;
    const done = earlier?.files ?? [];
    const { scenes, failed, orders } = earlier?.resume ?? {
      scenes: themes
        ? await writeThemedScenes(text, description, themes, category, signal)
        : await writeScenes(text, description, count, category, signal),
      failed: [],
      orders: {},
    };
    let reference = earlier?.resume.reference;
    const soFar = (): ColoringPagesResult => ({ folder, total: scenes.length, failed: failed.length, files: done });
    const save = () => {
      const progress = { ...soFar(), resume: { scenes, failed, orders, reference } };
      report(Buffer.byteLength(JSON.stringify(progress)) <= LARGEST_PROGRESS ? progress : soFar());
    };
    save();

    /** Draws again when a drawing fails or has a flaw. Keeps the better one. */
    const drawWell = async (page: number, scene: string) => {
      const order = coloringPageOrder(category, drawingPrompt(category, scene, { style, fills, hasReference: Boolean(reference) }), { reference, fills });
      let best: { drawing: Buffer; problems: string[] } | undefined;
      for (let attempt = 1; attempt <= DRAWINGS_PER_PAGE; attempt++) {
        try {
          const drawing = await model.draw(order, signal, {
            requestId: orders[page],
            onOrdered: (requestId) => {
              orders[page] = requestId;
              save();
            },
          });
          const problems = await findProblems(drawing, { mayTouchEdges: Boolean(fills) });
          if (!best || problems.length < best.problems.length) best = { drawing, problems };
          if (problems.length === 0) break;
          logger.info({ job: job.id, page, problems }, 'a drawing has a flaw');
        } catch (error) {
          signal.throwIfAborted();
          logger.warn({ err: error, job: job.id, page }, 'could not draw a page');
          if (attempt === DRAWINGS_PER_PAGE && !best) throw error;
        }
        if (attempt < DRAWINGS_PER_PAGE) delete orders[page];
      }
      return best!;
    };

    const upload = async (page: number, picture: Buffer) => {
      for (let attempt = 1; ; attempt++) {
        signal.throwIfAborted();
        try {
          return await files.upload(path, `page_${page}.png`, picture, ['drawing']);
        } catch (error) {
          if (attempt === UPLOAD_TRIES) throw error;
          await sleep(1_000 * attempt, undefined, { signal });
        }
      }
    };

    const makePage = async (page: number, scene: string) => {
      signal.throwIfAborted();
      try {
        const { drawing, problems } = await drawWell(page, scene);
        if (style && !reference && problems.length === 0) {
          reference = await model.lend(drawing, 'image/png').catch((error: unknown) => {
            logger.warn({ err: error, job: job.id }, 'could not lend the reference');
            return undefined;
          });
        }
        const { fileId, url } = await upload(page, await toPrintPage(drawing, fills));
        done.push({ page, fileId, url, ...(problems.length > 0 && { problems }) });
      } catch (error) {
        signal.throwIfAborted();
        logger.warn({ err: error, job: job.id, page }, 'gave up on a page');
        failed.push(page);
      }
      delete orders[page];
      save();
    };

    const finished = new Set([...failed, ...done.map(({ page }) => page)]);
    const open = scenes.map((scene, index) => ({ page: index + 1, scene })).filter(({ page }) => !finished.has(page));
    for (let attempt = 1; style && !reference && open.length > 0 && attempt <= REFERENCE_TRIES; attempt++) {
      const { page, scene } = open.shift()!;
      await limit(() => makePage(page, scene));
    }
    // Waits for every page, also when the job is lost, so that nothing goes on in the background.
    await Promise.allSettled(open.map(({ page, scene }) => limit(() => makePage(page, scene))));
    signal.throwIfAborted();

    if (done.length === 0) throw new HttpError(502, 'generation_failed', 'We could not draw any page. Your credits are back.');
    done.sort((a, b) => a.page - b.page);

    const batch: Batch = {
      userId: job.owner_id, folder,
      scenes: done.map(({ page }) => scenes[page - 1]!),
      files: done.map(({ fileId, url }) => ({ fileId, url })),
    };
    await remember(batch).catch((error: unknown) => logger.warn({ err: error, job: job.id }, 'could not save the history'));
    return { result: soFar(), creditsUsed: done.length };
  };
}
