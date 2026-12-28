import type { ColoringSettings, CoverText, PrintSettings, PuzzleWords, TitleText, WordSearchSettings } from './book.ts';
import { drawCover, type CoverDesign } from './pdf/cover.ts';
import { drawInterior } from './pdf/interior.ts';
import { mazePages } from './pdf/puzzles/maze.ts';
import type { PuzzlePages } from './pdf/puzzles/pages.ts';
import { sudokuPages } from './pdf/puzzles/sudoku.ts';
import { wordSearchPages } from './pdf/puzzles/word-search.ts';
import { checkCover, checkInterior, type Check } from './preflight/check.ts';
import { readImages } from './preflight/read-images.ts';
import { readPdf } from './preflight/read-pdf.ts';
import type { Difficulty } from './puzzles/difficulty.ts';
import { forPuzzle } from './puzzles/error.ts';
import { createMaze, MAZE_SIZES } from './puzzles/maze.ts';
import { createSudoku, type Sudoku } from './puzzles/sudoku.ts';
import { createWordSearch } from './puzzles/word-search.ts';

export type PrintFile = { pdf: Uint8Array; checks: Check[] };

/** Called after each puzzle is made. Drawing the pages comes after the last one. */
export type OnProgress = (done: number, total: number) => void;

/** More than the most puzzles in a book, so books with different seeds share no puzzle. */
const SEEDS_PER_BOOK = 1000;

/** Hard sudokus are slow to make, so a new title or page size must not make them again. */
const madeSudokus = new Map<string, Sudoku>();
const MAX_MADE_SUDOKUS = 1000;

/**
 * Draws the inside of the book and checks it against the KDP rules. The same input
 * always gives the same pages. Only word searches need word lists.
 */
export async function makeInterior(
  settings: PrintSettings, text: TitleText, words: readonly PuzzleWords[] = [],
  { onProgress = () => {} }: { onProgress?: OnProgress } = {},
): Promise<PrintFile & { pageCount: number }> {
  const pdf = await drawInterior(settings, text, createPages(settings, words, onProgress));
  const file = await readPdf(pdf);
  return { pdf, pageCount: file.pages.length, checks: checkInterior(file, settings, text) };
}

/**
 * The title page, the how-to page, the first puzzle and its solution, exactly as in the finished book.
 * Fast enough to draw again whenever a setting changes. It is not checked, so it is not for upload.
 */
export function makePreview(settings: PrintSettings, text: TitleText, words: readonly PuzzleWords[] = []): Promise<Uint8Array> {
  const firstPuzzle = createPages({ ...settings, puzzles: 1 }, words.slice(0, 1), () => {});
  // The margins depend on the length of the whole book, so the real settings are used here.
  return drawInterior(settings, text, firstPuzzle);
}

/** Draws the cover for a finished interior, whose page count decides the width of the spine. */
export async function makeCover(
  settings: PrintSettings | ColoringSettings, text: CoverText, pageCount: number, design: CoverDesign = {},
): Promise<PrintFile> {
  const pdf = await drawCover(settings, text, pageCount, design);
  return { pdf, checks: checkCover(await readPdf(pdf), await readImages(pdf), settings, text, pageCount) };
}

function createPages(settings: PrintSettings, words: readonly PuzzleWords[], onProgress: OnProgress): PuzzlePages {
  if (settings.kind === 'word-search') return wordSearchPages(settings, createWordSearches(settings, words, onProgress));

  const { puzzles, difficulty, seed } = settings;
  const createAll = <T>(create: (seed: number) => T): T[] =>
    Array.from({ length: puzzles }, (_, index) => {
      const puzzle = create(seed * SEEDS_PER_BOOK + index);
      onProgress(index + 1, puzzles);
      return puzzle;
    });
  return settings.kind === 'sudoku'
    ? sudokuPages(settings, createAll((puzzleSeed) => reuseSudoku(difficulty, puzzleSeed)))
    : mazePages(settings, createAll((puzzleSeed) => createMaze({ size: MAZE_SIZES[difficulty], seed: puzzleSeed })));
}

function reuseSudoku(difficulty: Difficulty, seed: number): Sudoku {
  const key = `${difficulty} ${seed}`;
  const sudoku = madeSudokus.get(key) ?? createSudoku({ difficulty, seed });
  if (madeSudokus.size >= MAX_MADE_SUDOKUS) madeSudokus.clear();
  madeSudokus.set(key, sudoku);
  return sudoku;
}

/** A list may be shorter than the settings say, but a longer one could break the page layout. */
function createWordSearches(
  { puzzles, wordsPerPuzzle, gridSize, difficulty, seed }: WordSearchSettings, lists: readonly PuzzleWords[],
  onProgress: OnProgress,
): { title: string; puzzle: ReturnType<typeof createWordSearch> }[] {
  if (lists.length !== puzzles) {
    throw new Error(`The settings ask for ${puzzles} puzzles, but there are ${lists.length} word lists.`);
  }
  return lists.map(({ title, words }, index) =>
    forPuzzle(index, () => {
      if (words.length === 0) throw new Error('This puzzle has no words.');
      if (words.length > wordsPerPuzzle) throw new Error(`This puzzle has ${words.length} words. The limit is ${wordsPerPuzzle}.`);
      const puzzle = createWordSearch({ words, size: gridSize, difficulty, seed: seed + index });
      onProgress(index + 1, puzzles);
      return { title, puzzle };
    }),
  );
}
