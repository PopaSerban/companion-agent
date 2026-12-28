import { parseArgs } from 'node:util';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { bookSettingsSchema } from './book.ts';
import { buildBook } from './build.ts';
import { createAskClaude } from './claude.ts';
import { BookFolder } from './run/book-folder.ts';

const USAGE = `Usage:
  node src/cli.ts new <name> --theme "garden birds" --author "Your Name" [options]
  node src/cli.ts build <name>

Options for "new":
  --audience    kids, teens, adults or seniors     (adults)
  --puzzles     number of puzzles                  (60)
  --words       words per puzzle, 6 to 24          (18)
  --grid        letters per side, 10 to 20         (15)
  --difficulty  easy, medium or hard               (medium)
  --trim        6x9, 7x10, 8x10, 8.5x8.5 or 8.5x11 (8.5x11)
  --paper       white or cream                     (white)
  --seed        changes the grids and cover color  (1)`;

const booksRoot = fileURLToPath(new URL('../books', import.meta.url));

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      theme: { type: 'string' },
      author: { type: 'string' },
      audience: { type: 'string', default: 'adults' },
      puzzles: { type: 'string', default: '60' },
      words: { type: 'string', default: '18' },
      grid: { type: 'string', default: '15' },
      difficulty: { type: 'string', default: 'medium' },
      trim: { type: 'string', default: '8.5x11' },
      paper: { type: 'string', default: 'white' },
      seed: { type: 'string', default: '1' },
    },
  });
  const [command, slug] = positionals;
  if (!slug || (command !== 'new' && command !== 'build')) {
    console.error(USAGE);
    process.exitCode = 2;
    return;
  }

  if (command === 'new') {
    const settings = bookSettingsSchema.safeParse({
      slug,
      theme: values.theme,
      author: values.author,
      audience: values.audience,
      puzzles: Number(values.puzzles),
      wordsPerPuzzle: Number(values.words),
      gridSize: Number(values.grid),
      difficulty: values.difficulty,
      trim: values.trim,
      paper: values.paper,
      seed: Number(values.seed),
    });
    if (!settings.success) throw new Error(z.prettifyError(settings.error));
    const folder = new BookFolder(booksRoot, settings.data.slug);
    await folder.create(settings.data);
    console.log(`Created ${folder.path}`);
    return;
  }

  const folder = new BookFolder(booksRoot, bookSettingsSchema.shape.slug.parse(slug));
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

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
