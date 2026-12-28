import type { AskClaude } from './claude.ts';
import { makeCover, makeInterior } from './make-files.ts';
import { interiorPageCount, isLargePrint } from './pdf/interior.ts';
import type { Check } from './preflight/check.ts';
import { loadPlanPrompt, loadReviewPrompt, loadWordsPrompt } from './prompts.ts';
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

  log('Drawing the interior and the cover, and checking them against the KDP rules');
  const interior = await makeInterior(settings, plan, words);
  const cover = await makeCover(settings, plan, interior.pageCount);
  const checks = { interior: interior.checks, cover: cover.checks };
  await folder.write('interior.pdf', interior.pdf);
  await folder.write('cover.pdf', cover.pdf);
  await folder.saveChecks(checks);
  const calls = await folder.readCalls();
  const { pageCount } = interior;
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
