import { randomInt } from 'node:crypto';
import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { authorSchema, bookSettingsSchema, LAYOUT_VERSION, slugSchema } from './book.ts';
import { createClient } from '@supabase/supabase-js';
import { buildBook, checkSizes } from './build.ts';
import { changeAuthor } from './change-author.ts';
import { createAskClaude, type AskClaude } from './claude.ts';
import { makeListing } from './listing/make.ts';
import type { Spending } from './coloring/draw.ts';
import { createFalImageModel, type ImageModel } from './coloring/image-model.ts';
import { publishBook } from './library/publish.ts';
import type { Check } from './preflight/check.ts';
import { isPlaceholderAuthor } from './kdp/rules.ts';
import { BookFolder } from './run/book-folder.ts';
import { readDefaultAuthor, saveDefaultAuthor } from './run/default-author.ts';
import { spendingLimit } from './words/levels.ts';

const USAGE = `Usage:
  node src/cli.ts author "Your Name" [--book <name>]
  node src/cli.ts new <name> --theme "garden birds" [options]
  node src/cli.ts build <name> [--image-cost 3.00] [--max-cost 9.00]
  node src/cli.ts listing <name>
  node src/cli.ts publish <name>

"author" saves your name for every new book. With --book it changes one existing book and makes its files again.

Some books need drawings. "build" says what they may cost and pays fal.ai nothing until you give a limit
in dollars with --image-cost. You can also put your own drawings in the book's folder.

A book with word lists has a limit that fits its level. --max-cost sets another one, at API prices. Your Claude
plan counts the work against its usage limits instead of charging it.

"listing" writes the description, keywords and other answers for the KDP form to listing.md.

"publish" uploads a finished book for the web app. Four books stay there: a fifth replaces the oldest one,
whose original stays in its folder. It needs the settings from .env.example.

Options for "new":
  --kind        word-search, crossword, sudoku, maze, cryptogram,
                connect-dots, number-search, word-scramble,
                missing-vowels, hangman or coloring (word-search)
  --author      another author name for this book
  --audience    kids, teens, adults or seniors     (adults)
  --puzzles     number of puzzles                  (60)
  --words       words per puzzle, 6 to 24          (18, crosswords 16, shapes, scrambles and missing vowels 12, hangman 1, 2 or 4)
  --level       smart or expert: cheaper or better models for the word lists of
                word searches, scrambles, missing vowels and hangman (expert)
  --grid        most letters per side, 10 to 20    (15, shapes 20)
  --shape       circle, heart, star, tree or diamond, for word and number searches (square)
  --per-page    sudokus or mazes on a page: 1, 2 or 4, cryptograms: 1 or 2 (1)
  --large-print refuse settings whose puzzle text is under 16 pt (all kinds but
                crossword, maze and coloring)
  --facing-drawings  a drawing to color on the right of every page of puzzles,
                up to the cut edge. --detail sets its detail
  --look        storybook, cute, natural or ornamental: one look for all drawings
  --no-bleed    keep the drawings beside the puzzles inside the margins
  --cover       banner, card or frame: a cover with a pattern, a real puzzle,
                badges and pages from inside
  --motif       hearts, stars, flowers, dots, diamonds or stripes
  --colors      rose, sky, mint, sunny, lavender or night
  --font        heading font: atkinson, bangers, bebas-neue, berkshire-swash,
                fredoka, lilita-one, patrick-hand or playfair (atkinson)
  --heading     most points for a puzzle heading, 14 to 40 (24)
  --weight      regular or bold letters in a grid  (bold)
  --letters     normal or large letters in the cells of a word or number search (normal)
  --word-size   most points for the word list, 10 to 22 (16)
  --no-outline  no line around a word or number search
  --solutions   solutions on a page: 1, 2 or 4     (4)
  --name-page   add a page with "This book belongs to"
  --no-how-to   leave out the how-to page (not for connect-dots)
  --thank-you   add a thank-you page at the end
  --difficulty  easy, medium or hard               (medium)
  --drawings    drawings in a coloring book        (30)
  --detail      simple, medium or detailed drawings (medium)
  --trim        6x9, 7x10, 8x10, 8.5x8.5 or 8.5x11 (8.5x11)
  --paper       white or cream                     (white)
  --seed        changes the puzzles and cover color (random)`;

const COMMANDS = ['author', 'new', 'build', 'listing', 'publish'];

const publishEnvironment = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_SECRET_KEY: z.string().min(1),
  BOOK_OWNER_ID: z.uuid(),
});

const imageEnvironment = z.object({ FAL_KEY: z.string().min(1) });

const environmentFile = fileURLToPath(new URL('../.env', import.meta.url));
const booksRoot = fileURLToPath(new URL('../books', import.meta.url));

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      kind: { type: 'string', default: 'word-search' },
      theme: { type: 'string' },
      author: { type: 'string' },
      book: { type: 'string' },
      audience: { type: 'string', default: 'adults' },
      puzzles: { type: 'string', default: '60' },
      words: { type: 'string' },
      grid: { type: 'string' },
      level: { type: 'string' },
      shape: { type: 'string' },
      difficulty: { type: 'string', default: 'medium' },
      drawings: { type: 'string', default: '30' },
      detail: { type: 'string', default: 'medium' },
      'max-cost': { type: 'string' },
      'image-cost': { type: 'string' },
      trim: { type: 'string', default: '8.5x11' },
      paper: { type: 'string', default: 'white' },
      seed: { type: 'string' },
      'per-page': { type: 'string' },
      'large-print': { type: 'boolean' },
      'facing-drawings': { type: 'boolean' },
      look: { type: 'string' },
      'no-bleed': { type: 'boolean' },
      cover: { type: 'string' },
      motif: { type: 'string' },
      colors: { type: 'string' },
      font: { type: 'string' },
      heading: { type: 'string' },
      weight: { type: 'string' },
      letters: { type: 'string' },
      'word-size': { type: 'string' },
      'no-outline': { type: 'boolean' },
      solutions: { type: 'string' },
      'name-page': { type: 'boolean' },
      'no-how-to': { type: 'boolean' },
      'thank-you': { type: 'boolean' },
    },
  });
  const [command, slug] = positionals;
  if (!slug || !command || !COMMANDS.includes(command)) {
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }

  if (command === 'author') {
    await setAuthor(slug, values.book);
    return;
  }

  if (command === 'new') {
    const author = values.author ?? (await readDefaultAuthor(booksRoot));
    if (!author) throw new Error('Whose name goes on the book? Save it once with: node src/cli.ts author "Your Name"');
    if (values['per-page'] && !['sudoku', 'maze', 'cryptogram'].includes(values.kind)) {
      throw new Error('--per-page is for sudoku, maze and cryptogram books. Other books have one puzzle or drawing on a page.');
    }
    if (values['large-print'] && ['crossword', 'maze', 'coloring'].includes(values.kind)) {
      throw new Error('--large-print is not for crossword, maze and coloring books.');
    }
    if (values.shape && !['word-search', 'number-search'].includes(values.kind)) throw new Error('--shape is for word and number searches.');
    const hasWordLists = ['word-search', 'word-scramble', 'missing-vowels', 'hangman'].includes(values.kind);
    if (values.level && !hasWordLists) throw new Error('--level is for word searches, scrambles, missing vowels and hangman.');
    const wordsByKind: Record<string, number> = { crossword: 16, 'word-scramble': 12, 'missing-vowels': 12, hangman: 2 };
    const defaultWords = values.shape ? 12 : wordsByKind[values.kind] ?? 18;
    if (!values.cover && (values.motif || values.colors)) throw new Error('--motif and --colors are for a cover template. Add --cover.');
    if (values.kind === 'coloring' && values['facing-drawings']) throw new Error('--facing-drawings is for puzzle books.');
    if (values.kind !== 'coloring' && !values['facing-drawings'] && (values.look || values['no-bleed'])) {
      throw new Error('--look and --no-bleed are for books with drawings. Add --facing-drawings.');
    }
    const style = {
      ...(values.font && { headingFont: values.font }),
      ...(values.heading && { headingSize: Number(values.heading) }),
      ...(values.weight && { letterWeight: values.weight }),
      ...(values.letters && { letterSize: values.letters }),
      ...(values['word-size'] && { wordSize: Number(values['word-size']) }),
      ...(values['no-outline'] && { outline: false }),
      ...(values.solutions && { solutionsPerPage: Number(values.solutions) }),
    };
    const readyPages = {
      ...(values['name-page'] && { name: true }),
      ...(values['no-how-to'] && { howToPlay: false }),
      ...(values['thank-you'] && { thankYou: true }),
    };
    if (values.kind === 'coloring' && Object.keys(readyPages).length > 0) {
      throw new Error('--name-page, --no-how-to and --thank-you are for puzzle books. A coloring book always has a name page.');
    }
    const settings = bookSettingsSchema.safeParse({
      kind: values.kind,
      ...(values.kind === 'coloring'
        ? { drawings: Number(values.drawings), detail: values.detail, ...(values.look && { look: values.look }) }
        : { puzzles: Number(values.puzzles), difficulty: values.difficulty }),
      ...(['word-search', 'number-search', 'crossword', 'word-scramble', 'missing-vowels', 'hangman'].includes(values.kind) && {
        wordsPerPuzzle: Number(values.words ?? defaultWords),
      }),
      ...(['word-search', 'number-search', 'crossword'].includes(values.kind) && {
        gridSize: Number(values.grid ?? (values.shape ? 20 : 15)),
      }),
      ...(values.shape && { shape: values.shape }),
      ...(hasWordLists && { level: values.level ?? 'expert' }),
      ...(values['per-page'] && { puzzlesPerPage: Number(values['per-page']) }),
      ...(values['large-print'] && { largePrint: true }),
      ...(values['facing-drawings'] && {
        facingDrawings: { detail: values.detail, ...(values.look && { look: values.look }), ...(values['no-bleed'] && { bleed: false }) },
      }),
      ...(values.cover && { cover: { template: values.cover, ...(values.motif && { motif: values.motif }), ...(values.colors && { colors: values.colors }) } }),
      ...(Object.keys(style).length > 0 && { style }),
      ...(Object.keys(readyPages).length > 0 && { readyPages }),
      slug,
      theme: values.theme,
      author,
      audience: values.audience,
      trim: values.trim,
      paper: values.paper,
      layoutVersion: LAYOUT_VERSION,
      // Books with the same seed would hold the same sudokus or mazes.
      seed: values.seed === undefined ? randomInt(1_000_000) : Number(values.seed),
    });
    if (!settings.success) throw new Error(z.prettifyError(settings.error));
    checkSizes(settings.data);
    const folder = new BookFolder(booksRoot, settings.data.slug);
    await folder.create(settings.data);
    console.log(`Created ${folder.path}`);
    return;
  }

  const folder = new BookFolder(booksRoot, slugSchema.parse(slug));
  if (command === 'publish') {
    await publish(folder);
    return;
  }

  if (command === 'listing') {
    const ask = createAskClaude((call) => folder.recordCall(call));
    reportFailures(await makeListing(folder, ask, console.log), 'The listing breaks these rules. Correct listing.json or plan.json and run this again:');
    console.log(`See ${folder.path}/listing.md`);
    return;
  }
  const ask = await createBookAsk(folder, readDollars('--max-cost', values['max-cost']));
  const spending = readSpending(readDollars('--image-cost', values['image-cost']));
  const { pageCount, failedChecks } = await buildBook(folder, ask, console.log, spending);
  if (reportFailures(failedChecks, 'The files are not ready for KDP:')) return;
  console.log(`Ready: ${pageCount} pages, all checks passed. See ${folder.path}/report.md`);
}

async function setAuthor(name: string, book: string | undefined): Promise<void> {
  const author = authorSchema.parse(name);
  if (isPlaceholderAuthor(author)) throw new Error(`"${author}" is a placeholder. Use the name that goes on your books.`);
  if (book === undefined) {
    await saveDefaultAuthor(booksRoot, author);
    console.log(`New books will be by ${author}. To change an existing one, add --book <name>.`);
    return;
  }
  const folder = new BookFolder(booksRoot, slugSchema.parse(book));
  const result = await changeAuthor(folder, author, await createBookAsk(folder), console.log);
  if (!result) console.log(`${book} is now by ${author}. Build it to make its files.`);
  else if (!reportFailures(result.failedChecks, 'The files are not ready for KDP:')) {
    console.log(`${book} is now by ${author}, and all checks passed. Publish it again to update the web app.`);
  }
}

/** Word lists get the models and the spending limit of their level. */
async function createBookAsk(folder: BookFolder, maxCostUsd?: number): Promise<AskClaude> {
  const settings = await folder.readSettings();
  const level = 'level' in settings ? settings.level : undefined;
  const spentUsd = (await folder.readCalls()).reduce((sum, { costUsd }) => sum + costUsd, 0);
  const limit = level && 'puzzles' in settings
    ? { maxCostUsd: maxCostUsd ?? spendingLimit(level, settings.puzzles), spentUsd }
    : undefined;
  return createAskClaude((call) => folder.recordCall(call), { level, limit });
}

function readDollars(option: string, value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  return z.coerce.number(`Give ${option} in dollars, such as 3.00.`).positive().parse(value);
}

function reportFailures(failed: readonly Check[], heading: string): boolean {
  if (failed.length === 0) return false;
  console.error(heading);
  // The inside and the cover can fail for the same reason.
  const lines = failed.map(({ name, detail, fix }) => `- ${name}: ${detail}${fix ? `. ${fix}` : ''}`);
  for (const line of new Set(lines)) console.error(line);
  process.exitCode = 1;
  return true;
}

/** The model reads its key only when the first picture is ordered, so the key never reaches the Claude process. */
function readSpending(maxCostUsd: number | undefined): Spending | undefined {
  if (maxCostUsd === undefined) return undefined;
  let model: ImageModel | undefined;
  const connect = () => (model ??= createFalImageModel(readEnvironment(imageEnvironment).FAL_KEY));
  return {
    maxCostUsd,
    model: { submit: (request) => connect().submit(request), collect: (...order) => connect().collect(...order), lend: (png) => connect().lend(png) },
  };
}

function readEnvironment<T>(schema: z.ZodType<T>): T {
  if (existsSync(environmentFile)) process.loadEnvFile(environmentFile);
  const environment = schema.safeParse(process.env);
  if (environment.success) return environment.data;
  throw new Error(`Set these in book-agent/.env, as .env.example shows:\n${z.prettifyError(environment.error)}`);
}

async function publish(folder: BookFolder): Promise<void> {
  // Loaded only here, so that the secret key never reaches the Claude process.
  const { SUPABASE_URL, SUPABASE_SECRET_KEY, BOOK_OWNER_ID } = readEnvironment(publishEnvironment);
  const database = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  const hasOriginal = (slug: string) =>
    new BookFolder(booksRoot, slug).readFinished().then(() => true, () => false);
  const { bookId, passed } = await publishBook(folder, database, BOOK_OWNER_ID, hasOriginal, console.log);
  console.log(`Uploaded as book ${bookId}${passed ? '' : ', marked as failed because of its KDP checks'}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
