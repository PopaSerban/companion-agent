import type { PuzzleWords } from './book.ts';
import type { AskClaude } from './claude.ts';
import { drawCover } from './pdf/cover.ts';
import { drawInterior, interiorPageCount, isLargePrint } from './pdf/interior.ts';
import { checkCover, checkInterior, type Check } from './preflight/check.ts';
import { readPdf } from './preflight/read-pdf.ts';
import { loadPlanPrompt, loadReviewPrompt, loadWordsPrompt } from './prompts.ts';
import { createWordSearch } from './puzzles/word-search.ts';
import type { BookFolder } from './run/book-folder.ts';
import { formatReport } from './run/report.ts';
import { pageLimits } from './kdp/rules.ts';
import { planBook } from './words/plan.ts';
import { writeWords } from './words/write.ts';

export type BuildResult = { pageCount: number; failedChecks: Check[] };

/** Takes a book from its settings to checked print files. Safe to run again at any point. */
export async function buildBook(folder: BookFolder, ask: AskClaude, log: (line: string) => void): Promise<BuildResult> {
  const settings = await folder.readSettings();
  const largePrint = isLargePrint(settings);
  checkPageCount(settings);

  let plan = await folder.readPlan();
  if (!plan) {
    log('Planning the book');
    plan = await planBook(settings, largePrint, await loadPlanPrompt(), ask);
    await folder.savePlan(plan);
  }

  const prompts = { write: await loadWordsPrompt(), review: await loadReviewPrompt() };
  const words = await writeWords(settings, plan.puzzleThemes, await folder.readWords(), prompts, ask, async (done) => {
    await folder.saveWords(done);
    log(`Words ready for ${done.length} of ${settings.puzzles} puzzles`);
  });

  log('Drawing the interior and the cover');
  const puzzles = words.map(({ title, words: list }: PuzzleWords, index) => ({
    title,
    puzzle: createWordSearch({
      words: list, size: settings.gridSize, difficulty: settings.difficulty, seed: settings.seed + index,
    }),
  }));
  const interiorBytes = await drawInterior(settings, plan, puzzles);
  const interior = await readPdf(interiorBytes);
  const pageCount = interior.pages.length;
  const coverBytes = await drawCover(settings, plan, pageCount);
  const cover = await readPdf(coverBytes);

  log('Checking the files against the KDP rules');
  const checks = {
    interior: checkInterior(interior, settings, plan),
    cover: checkCover(cover, settings, plan, pageCount),
  };
  await folder.write('interior.pdf', interiorBytes);
  await folder.write('cover.pdf', coverBytes);
  await folder.write('checks.json', `${JSON.stringify(checks, null, 2)}\n`);
  const calls = await folder.readCalls();
  await folder.write('report.md', formatReport({ settings, plan, pageCount, largePrint, ...checks, calls }));
  return { pageCount, failedChecks: [...checks.interior, ...checks.cover].filter(({ passed }) => !passed) };
}

/** Fails before any words are written, not after. */
function checkPageCount({ puzzles, trim, paper }: Awaited<ReturnType<BookFolder['readSettings']>>): void {
  const pages = interiorPageCount(puzzles);
  const { min, max } = pageLimits(trim, paper);
  if (pages < min || pages > max) {
    throw new Error(`${puzzles} puzzles make ${pages} pages. KDP accepts ${min} to ${max}, so change the number of puzzles.`);
  }
}
