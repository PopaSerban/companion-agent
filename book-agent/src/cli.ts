import { randomInt } from 'node:crypto';
import { existsSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { bookSettingsSchema, slugSchema } from './book.ts';
import { createClient } from '@supabase/supabase-js';
import { buildBook } from './build.ts';
import { createAskClaude } from './claude.ts';
import { publishBook } from './library/publish.ts';
import { BookFolder } from './run/book-folder.ts';

const USAGE = `Usage:
  node src/cli.ts new <name> --theme "garden birds" --author "Your Name" [options]
  node src/cli.ts build <name>
  node src/cli.ts publish <name>

"publish" uploads a finished book for the web app. It needs the settings from .env.example.

Options for "new":
  --kind        word-search, sudoku or maze        (word-search)
  --audience    kids, teens, adults or seniors     (adults)
  --puzzles     number of puzzles                  (60)
  --words       words per word search, 6 to 24     (18)
  --grid        letters per side, 10 to 20         (15)
  --difficulty  easy, medium or hard               (medium)
  --trim        6x9, 7x10, 8x10, 8.5x8.5 or 8.5x11 (8.5x11)
  --paper       white or cream                     (white)
  --seed        changes the puzzles and cover color (random)`;

const COMMANDS = ['new', 'build', 'publish'];

const publishEnvironment = z.object({
  SUPABASE_URL: z.url(),
  SUPABASE_SECRET_KEY: z.string().min(1),
  BOOK_OWNER_ID: z.uuid(),
});

const environmentFile = fileURLToPath(new URL('../.env', import.meta.url));
const booksRoot = fileURLToPath(new URL('../books', import.meta.url));

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      kind: { type: 'string', default: 'word-search' },
      theme: { type: 'string' },
      author: { type: 'string' },
      audience: { type: 'string', default: 'adults' },
      puzzles: { type: 'string', default: '60' },
      words: { type: 'string', default: '18' },
      grid: { type: 'string', default: '15' },
      difficulty: { type: 'string', default: 'medium' },
      trim: { type: 'string', default: '8.5x11' },
      paper: { type: 'string', default: 'white' },
      seed: { type: 'string' },
    },
  });
  const [command, slug] = positionals;
  if (!slug || !command || !COMMANDS.includes(command)) {
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }

  if (command === 'new') {
    const settings = bookSettingsSchema.safeParse({
      kind: values.kind,
      ...(values.kind === 'word-search' && { wordsPerPuzzle: Number(values.words), gridSize: Number(values.grid) }),
      slug,
      theme: values.theme,
      author: values.author,
      audience: values.audience,
      puzzles: Number(values.puzzles),
      difficulty: values.difficulty,
      trim: values.trim,
      paper: values.paper,
      // Books with the same seed would hold the same sudokus or mazes.
      seed: values.seed === undefined ? randomInt(1_000_000) : Number(values.seed),
    });
    if (!settings.success) throw new Error(z.prettifyError(settings.error));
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

  const ask = createAskClaude((call) => folder.recordCall(call));
  const { pageCount, failedChecks } = await buildBook(folder, ask, console.log);
  if (failedChecks.length > 0) {
    console.error('The files are not ready for KDP:');
    for (const { name, detail } of failedChecks) console.error(`- ${name}: ${detail}`);
    process.exitCode = 1;
    return;
  }
  console.log(`Ready: ${pageCount} pages, all checks passed. See ${folder.path}/report.md`);
}

async function publish(folder: BookFolder): Promise<void> {
  // Loaded only here, so that the secret key never reaches the Claude process.
  if (existsSync(environmentFile)) process.loadEnvFile(environmentFile);
  const environment = publishEnvironment.safeParse(process.env);
  if (!environment.success) {
    throw new Error(`Set these in book-agent/.env, as .env.example shows:\n${z.prettifyError(environment.error)}`);
  }
  const { SUPABASE_URL, SUPABASE_SECRET_KEY, BOOK_OWNER_ID } = environment.data;
  const database = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, { auth: { persistSession: false } });
  const { bookId, passed } = await publishBook(folder, database, BOOK_OWNER_ID, console.log);
  console.log(`Uploaded as book ${bookId}${passed ? '' : ', marked as failed because of its KDP checks'}`);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
