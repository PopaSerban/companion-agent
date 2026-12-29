import type { BookPlan, BookSettings, ColoringBook, PuzzleBook, PuzzleWords, WordListBook } from './book.ts';
import { SpendingLimitError, type AskClaude } from './claude.ts';
import { drawMissing, type Spending } from './coloring/draw.ts';
import { facingDrawings, makeColoringInterior } from './coloring/make.ts';
import { pageLimits } from './kdp/rules.ts';
import { coverPuzzle, makeCover, makeInterior, type PrintFile, type PuzzleContent } from './make-files.ts';
import { findSizeProblem, isLargePrint } from './pdf/sizes.ts';
import { bookPageCount, facingDrawingCount, hasBleed, samplePages } from './pdf/layout.ts';
import type { Check } from './preflight/check.ts';
import {
  loadClueReviewPrompt, loadCluesPrompt, loadColoringPlanPrompt, loadCoverPrompt, loadFacingDrawingsPrompt, loadPlanPrompt,
  loadTextReviewPrompt, loadTextsPrompt, loadWordPrompts,
} from './prompts.ts';
import type { BookFolder } from './run/book-folder.ts';
import { formatMisspellings, formatReport } from './run/report.ts';
import { findKnownNames } from './words/known-names.ts';
import { findMisspellings } from './words/spelling.ts';
import type { CoverPuzzle } from './cover/content.ts';
import { drawJpegs } from './pdf/preview.ts';
import type { CoverArt } from './pdf/template-cover.ts';
import { planColoringBook, planCover, planFacingDrawings, planThemedBook } from './words/plan.ts';
import { writeClues } from './words/write-clues.ts';
import { writeTexts } from './words/write-texts.ts';
import { editWords, writeWords, type WordStore } from './words/write.ts';

export type BuildResult = { pageCount: number; failedChecks: Check[] };
type Log = (line: string) => void;
type PrintFiles = { interior: PrintFile & { pageCount: number }; cover: PrintFile; entries?: string[] };

/**
 * Takes a book from its settings to checked print files. Safe to run again at any point.
 * Without `spending` no picture is ever paid for.
 */
export async function buildBook(folder: BookFolder, ask: AskClaude, log: Log, spending?: Spending): Promise<BuildResult> {
  const settings = await folder.readSettings();
  const largePrint = settings.kind !== 'coloring' && isLargePrint(settings);
  checkSizes(settings);

  let plan = await folder.readPlan();
  if (!plan) {
    log('Planning the book');
    plan = await planBook(settings, largePrint, ask);
    await folder.savePlan(plan);
  }

  const { interior, cover, entries = [] } = settings.kind === 'coloring'
    ? await makeColoringFiles(settings, plan, folder, log, spending)
    : await makePuzzleFiles(settings, plan, folder, ask, log, spending);
  const checks = { interior: interior.checks, cover: cover.checks };
  const misspellings = await findMisspellings(
    [plan.title, plan.subtitle, plan.backCoverText].join('\n'), [settings.author, settings.theme, ...(settings.knownWords ?? [])],
  );
  if (misspellings.length > 0) log(`Please check the spelling on the cover: ${formatMisspellings(misspellings)}`);
  const knownNames = findKnownNames(entries);
  await folder.write('interior.pdf', interior.pdf);
  await folder.write('cover.pdf', cover.pdf);
  await folder.saveChecks(checks);
  const calls = await folder.readCalls();
  const imageOrders = await folder.readImageOrders();
  const { pageCount } = interior;
  await folder.write('report.md', formatReport({ settings, plan, pageCount, largePrint, ...checks, misspellings, knownNames, calls, imageOrders }));
  return { pageCount, failedChecks: [...checks.interior, ...checks.cover].filter(({ passed }) => !passed) };
}

async function planBook(settings: BookSettings, largePrint: boolean, ask: AskClaude): Promise<BookPlan> {
  switch (settings.kind) {
    case 'word-search':
    case 'word-scramble':
    case 'missing-vowels':
    case 'hangman':
    case 'crossword': return planThemedBook(settings, largePrint, await loadPlanPrompt(), ask);
    case 'coloring': return planColoringBook(settings, await loadColoringPlanPrompt(), ask);
    default: return planCover(settings, largePrint, await loadCoverPrompt(), ask);
  }
}

async function makePuzzleFiles(
  settings: PuzzleBook, plan: BookPlan, folder: BookFolder, ask: AskClaude, log: Log, spending: Spending | undefined,
): Promise<PrintFiles> {
  const content = await writeContent(settings, plan, folder, ask, log);
  if (settings.facingDrawings) await prepareDrawings(settings, content, folder, ask, log, spending);
  log('Drawing the interior and the cover, and checking them against the KDP rules');
  const drawings = settings.facingDrawings && facingDrawings(settings, (index) => folder.readDrawing(index + 1));
  const interior = await makeInterior(settings, plan, content, { drawings });
  const entries = content.flatMap((item) => ('words' in item ? item.words : 'clues' in item ? item.clues.map(({ answer }) => answer) : []));
  const art = settings.cover && (await coverArt(interior.pdf, samplePages(settings), coverPuzzle(settings, content)));
  return { interior, cover: await makeCover(settings, plan, interior.pageCount, art), entries };
}

/** The title page is first, and every drawing has an empty back. */
const SAMPLE_DRAWINGS = [3, 5, 7];
/** Pixels. Wide enough for the front of the largest book, and for a small page on the back. */
const [FRONT_WIDTH, INSIDE_WIDTH] = [2400, 1200];

/** What a cover template shows from the finished book. Without a puzzle, a page is on the front. */
async function coverArt(interior: Uint8Array, pages: number[], puzzle?: CoverPuzzle): Promise<CoverArt> {
  if (puzzle) return { puzzle, insidePages: await drawJpegs(interior, INSIDE_WIDTH, pages) };
  const [frontPage] = await drawJpegs(interior, FRONT_WIDTH, pages.slice(0, 1));
  return { frontPage, insidePages: await drawJpegs(interior, INSIDE_WIDTH, pages.slice(1)) };
}

/** Plans and orders the drawings beside the puzzles, as far as they are missing. */
async function prepareDrawings(
  settings: PuzzleBook, content: PuzzleContent, folder: BookFolder, ask: AskClaude, log: Log, spending: Spending | undefined,
): Promise<void> {
  // Writing the words can change the plan, so it is read again.
  let plan = (await folder.readPlan())!;
  const count = facingDrawingCount(settings);
  if (plan.drawings.length < count) {
    log('Planning the drawings');
    plan = { ...plan, drawings: await planFacingDrawings(settings, puzzlesByPage(settings, content), await loadFacingDrawingsPrompt(), ask) };
    await folder.savePlan(plan);
  }
  const { detail, look } = settings.facingDrawings!;
  const { audience, trim } = settings;
  await drawMissing({ audience, detail, trim, look, bleed: hasBleed(settings) }, plan.drawings.slice(0, count), folder, spending, log);
}

/** The titles and words beside each drawing. Sudokus and mazes have none. */
function puzzlesByPage(settings: PuzzleBook, content: PuzzleContent): { title: string; words: string[] }[][] {
  const puzzles = content.map((item) => ({
    title: item.title,
    words: 'words' in item ? item.words : 'clues' in item ? item.clues.map(({ answer }) => answer) : [],
  }));
  const perPage = 'puzzlesPerPage' in settings ? settings.puzzlesPerPage ?? 1 : 1;
  return Array.from({ length: facingDrawingCount(settings) }, (_, page) => puzzles.slice(page * perPage, (page + 1) * perPage));
}

async function makeColoringFiles(
  settings: ColoringBook, plan: BookPlan, folder: BookFolder, log: Log, spending: Spending | undefined,
): Promise<PrintFiles> {
  await drawMissing(settings, plan.drawings, folder, spending, log);
  log('Cleaning the drawings, making the files and checking them against the KDP rules');
  const interior = await makeColoringInterior(settings, plan, (index) => folder.readDrawing(index + 1));
  return { interior, cover: await makeCover(settings, plan, interior.pageCount, {
    drawing: interior.firstDrawing, ...(settings.cover && (await coverArt(interior.pdf, SAMPLE_DRAWINGS))),
  }) };
}

/** Sudokus, mazes, number searches and connect-the-dots pictures need no words. */
async function writeContent(
  settings: PuzzleBook, plan: BookPlan, folder: BookFolder, ask: AskClaude, log: Log,
): Promise<PuzzleContent> {
  if (settings.kind === 'word-search' || settings.kind === 'word-scramble' || settings.kind === 'missing-vowels' || settings.kind === 'hangman') {
    return writeWordLists(settings, plan, folder, ask, log);
  }
  if (settings.kind === 'crossword') {
    const prompts = { write: await loadCluesPrompt(), review: await loadClueReviewPrompt() };
    return writeClues(settings, plan.puzzleThemes, await folder.readClues(), prompts, ask, async (done) => {
      await folder.saveClues(done);
      log(`Clues ready for ${done.length} of ${settings.puzzles} puzzles`);
    });
  }
  if (settings.kind === 'cryptogram') {
    const prompts = { write: await loadTextsPrompt(), review: await loadTextReviewPrompt() };
    return writeTexts(settings, await folder.readTexts(), prompts, ask, async (done) => {
      await folder.saveTexts(done);
      log(`Texts ready for ${done.length} of ${settings.puzzles} puzzles`);
    });
  }
  return [];
}

async function writeWordLists(
  settings: WordListBook, plan: BookPlan, folder: BookFolder, ask: AskClaude, log: Log,
): Promise<PuzzleWords[]> {
  let { puzzleThemes } = plan;
  const store: WordStore = {
    async saveWords(done) {
      await folder.saveWords(done);
      log(`Words ready for ${done.length} of ${settings.puzzles} puzzles`);
    },
    async saveThemes(themes) {
      puzzleThemes = themes;
      await folder.savePlan({ ...plan, puzzleThemes });
    },
  };
  const context = { settings, prompts: await loadWordPrompts(), ask };
  const finished = await folder.readWords();
  const words = await writeWords(context, puzzleThemes, finished, store);

  const hasNewWords = finished.length < words.length;
  const wasEdited = !settings.level || (await folder.readEdits()) !== undefined;
  if (wasEdited && !hasNewWords) return words;
  try {
    log('Reading all lists together');
    const { puzzles, edits } = await editWords(context, puzzleThemes, words, store);
    await folder.saveEdits(edits);
    return puzzles;
  } catch (error) {
    if (!(error instanceof SpendingLimitError)) throw error;
    // Every list has already passed its own checks, so the book can be finished.
    log(`Skipped the final reading. ${error.message}`);
    return folder.readWords();
  }
}

/** Fails before anything is written or paid for, not after. */
export function checkSizes(settings: BookSettings): void {
  const pages = bookPageCount(settings);
  const sizeProblem = settings.kind !== 'coloring' && findSizeProblem(settings);
  if (sizeProblem) throw new Error(sizeProblem);
  const { min, max } = pageLimits(settings.trim, settings.paper);
  if (pages < min || pages > max) {
    const [amount, unit] = settings.kind === 'coloring' ? [settings.drawings, 'drawings'] : [settings.puzzles, 'puzzles'];
    throw new Error(`${amount} ${unit} make ${pages} pages. KDP accepts ${min} to ${max}, so change the number of ${unit}.`);
  }
}
