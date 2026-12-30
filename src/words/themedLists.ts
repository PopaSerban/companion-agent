import type { Logger } from 'pino';
import { z } from 'zod';
import type { PuzzleTheme, PuzzleWords, WordListBook } from '../../book-agent/src/book.ts';
import { createAskClaude, type Connection } from '../../book-agent/src/claude.ts';
import { loadPlanPrompt, loadWordPrompts } from '../../book-agent/src/prompts.ts';
import { LEVELS, spendingLimit, type Level } from '../../book-agent/src/words/levels.ts';
import { planThemedBook } from '../../book-agent/src/words/plan.ts';
import { editWords, writeWords, type WordStore } from '../../book-agent/src/words/write.ts';
import { HttpError } from '../http/errors.ts';
import type { Handler } from '../jobs/worker.ts';

export const THEMED_LISTS = 'themed_word_lists';

/** The largest order still fits in the 64 KB that a job may hold. */
export const ThemedListsOrder = z.object({
  theme: z.string().trim().min(3).max(500),
  audience: z.enum(['kids', 'teens', 'adults', 'seniors']).default('adults'),
  puzzles: z.number().int().min(1).max(100).default(50),
  wordsPerPuzzle: z.number().int().min(6).max(24).default(18),
  /** Letters per side of the grid. No word is longer. */
  gridSize: z.number().int().min(10).max(20).default(15),
  level: z.enum(LEVELS).default('expert'),
});
type ThemedListsRequest = z.output<typeof ThemedListsOrder>;
/** While the job runs, `puzzles` holds the finished ones. */
export type ThemedListsResult = { total: number; puzzles: PuzzleWords[]; warning?: string };

/** One credit pays for about $0.07 of model use. */
const PRICES: Record<Level, { credits: number; puzzles: number }> = {
  smart: { credits: 1, puzzles: 25 },
  expert: { credits: 3, puzzles: 10 },
};
export const themedListCredits = (level: Level, puzzles: number) =>
  Math.ceil((puzzles * PRICES[level].credits) / PRICES[level].puzzles);

/** What a server that takes the job over needs, so that nothing is paid twice. */
const Progress = z.object({
  puzzles: z.array(z.object({ title: z.string(), words: z.array(z.string()) })),
  resume: z.object({ themes: z.array(z.object({ title: z.string(), scope: z.string() })).min(1), spentUsd: z.number() }),
});

/** Opens a connection for one job. The signal stops its requests. */
export type ConnectClaude = (signal: AbortSignal) => Connection;

/** Runs the word list agent of the book agent. Only finished puzzles cost credits. */
export function themedListsHandler(
  connect: ConnectClaude, countWork: (userId: string, count: number) => Promise<void>, logger: Logger,
): Handler {
  return async (job, signal, report) => {
    const order = ThemedListsOrder.parse(job.request);
    const { level, puzzles: total } = order;
    const earlier = Progress.safeParse(job.result).data;
    let puzzles: PuzzleWords[] = earlier?.puzzles ?? [];
    let themes: PuzzleTheme[] = earlier?.resume.themes ?? [];
    let spentUsd = earlier?.resume.spentUsd ?? 0;

    const ask = createAskClaude(async ({ costUsd }) => { spentUsd += costUsd; }, {
      level, limit: { maxCostUsd: spendingLimit(level, total), spentUsd }, connection: connect(signal),
    });
    const save = () => report({ total, puzzles, resume: { themes, spentUsd } });
    const store: WordStore = {
      async saveThemes(changed) { themes = [...changed]; },
      async saveWords(done) {
        puzzles = [...done];
        save();
      },
    };

    try {
      const settings = toBook(order);
      if (themes.length === 0) {
        themes = (await planThemedBook(settings, false, await loadPlanPrompt(), ask)).puzzleThemes;
        save();
      }
      const context = { settings, prompts: await loadWordPrompts(), ask };
      const written = await writeWords(context, themes, puzzles, store);
      puzzles = (await editWords(context, themes, written, store)).puzzles;
    } catch (error) {
      signal.throwIfAborted();
      if (puzzles.length === 0) {
        throw new HttpError(502, 'generation_failed', 'We could not write these word lists. Your credits are back.', { cause: error });
      }
      logger.warn({ err: error, job: job.id, finished: puzzles.length }, 'the word lists stopped early');
    }
    await countWork(job.owner_id, 1).catch((error: unknown) => logger.warn({ err: error, job: job.id }, 'could not count the word lists'));
    logger.info({ job: job.id, level, puzzles: puzzles.length, spentUsd }, 'word lists written');

    const warning = puzzles.length < total ? `We finished ${puzzles.length} of ${total} puzzles. You only pay for those.` : undefined;
    const result: ThemedListsResult = { total, puzzles, ...(warning && { warning }) };
    return { result, creditsUsed: themedListCredits(level, puzzles.length) };
  };
}

/** The agent writes for books. What only matters in print has no effect on the words. */
function toBook(order: ThemedListsRequest): WordListBook {
  return {
    ...order, kind: 'word-search', slug: 'web-order', author: 'Web app', difficulty: 'medium', trim: '8.5x11', paper: 'white', seed: 0,
  };
}
