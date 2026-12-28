import type { CoverText, PrintSettings, PuzzleWords, TitleText } from './book.ts';
import { drawCover } from './pdf/cover.ts';
import { drawInterior } from './pdf/interior.ts';
import { checkCover, checkInterior, type Check } from './preflight/check.ts';
import { readPdf } from './preflight/read-pdf.ts';
import { forPuzzle } from './puzzles/error.ts';
import { createWordSearch } from './puzzles/word-search.ts';

export type PrintFile = { pdf: Uint8Array; checks: Check[] };

/** Draws the inside of the book and checks it against the KDP rules. The same input always gives the same pages. */
export async function makeInterior(
  settings: PrintSettings, text: TitleText, words: readonly PuzzleWords[],
): Promise<PrintFile & { pageCount: number }> {
  if (words.length !== settings.puzzles) {
    throw new Error(`The settings ask for ${settings.puzzles} puzzles, but there are ${words.length} word lists.`);
  }
  const puzzles = words.map(({ title, words: list }, index) => ({
    title,
    puzzle: forPuzzle(index, () => createPuzzle(settings, list, index)),
  }));
  const pdf = await drawInterior(settings, text, puzzles);
  const file = await readPdf(pdf);
  return { pdf, pageCount: file.pages.length, checks: checkInterior(file, settings, text) };
}

/** A list may be shorter than the settings say, but a longer one could break the page layout. */
function createPuzzle({ wordsPerPuzzle, gridSize, difficulty, seed }: PrintSettings, words: readonly string[], index: number) {
  if (words.length === 0) throw new Error('This puzzle has no words.');
  if (words.length > wordsPerPuzzle) throw new Error(`This puzzle has ${words.length} words. The limit is ${wordsPerPuzzle}.`);
  return createWordSearch({ words, size: gridSize, difficulty, seed: seed + index });
}

/** Draws the cover for a finished interior, whose page count decides the width of the spine. */
export async function makeCover(settings: PrintSettings, text: CoverText, pageCount: number): Promise<PrintFile> {
  const pdf = await drawCover(settings, text, pageCount);
  return { pdf, checks: checkCover(await readPdf(pdf), settings, text, pageCount) };
}
