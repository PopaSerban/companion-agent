import type {
  ColoringSettings, CoverText, CrosswordSettings, CryptogramSettings, NumberSearchSettings, PrintSettings, PuzzleClues, PuzzleText, PuzzleWords, TitleText,
  HangmanSettings, MissingVowelsSettings, WordScrambleSettings, WordSearchSettings,
} from './book.ts';
import { drawTemplateCover, type CoverArt } from './pdf/template-cover.ts';
import type { CoverPuzzle } from './cover/content.ts';
import { drawCover, type CoverDesign } from './pdf/cover.ts';
import { hasBleed } from './pdf/layout.ts';
import type { DrawingSource } from './pdf/line-art.ts';
import { drawInterior } from './pdf/interior.ts';
import { connectDotsPages } from './pdf/puzzles/connect-dots.ts';
import { crosswordPages } from './pdf/puzzles/crossword.ts';
import { cryptogramPages } from './pdf/puzzles/cryptogram.ts';
import { mazePages } from './pdf/puzzles/maze.ts';
import type { PuzzlePages } from './pdf/puzzles/pages.ts';
import { sudokuPages } from './pdf/puzzles/sudoku.ts';
import { hangmanPages } from './pdf/puzzles/hangman.ts';
import { wordListPages, type TitledList } from './pdf/puzzles/word-list.ts';
import { wordSearchPages } from './pdf/puzzles/word-search.ts';
import { checkCover, checkDrawings, checkInterior, missingParts, type Check } from './preflight/check.ts';
import { readImages } from './preflight/read-images.ts';
import { readPdf } from './preflight/read-pdf.ts';
import { createConnectDots } from './puzzles/connect-dots.ts';
import { createCrossword } from './puzzles/crossword.ts';
import { createCryptogram, type Cryptogram } from './puzzles/cryptogram.ts';
import type { Difficulty } from './puzzles/difficulty.ts';
import { forPuzzle } from './puzzles/error.ts';
import { createMaze, MAZE_SIZES } from './puzzles/maze.ts';
import { createSudoku, type Sudoku } from './puzzles/sudoku.ts';
import { createHangman } from './puzzles/hangman.ts';
import { createMissingVowels } from './puzzles/missing-vowels.ts';
import { createWordScramble } from './puzzles/word-scramble.ts';
import { createNumberSearch, createWordSearch } from './puzzles/word-search.ts';
import { makeNumbers } from './words/numbers.ts';
import { findTextProblem } from './words/texts.ts';

export type PrintFile = { pdf: Uint8Array; checks: Check[] };

/** What the puzzles are made of. Sudokus, mazes and connect-the-dots pictures need nothing. */
export type PuzzleContent = readonly PuzzleWords[] | readonly PuzzleClues[] | readonly PuzzleText[];

/** Called after each puzzle is made. Drawing the pages comes after the last one. */
export type OnProgress = (done: number, total: number) => void;

/** How many letters of a cryptogram are filled in. */
const GIVEN_LETTERS: Record<Difficulty, number> = { easy: 4, medium: 2, hard: 0 };

/** More than the most puzzles in a book, so books with different seeds share no puzzle. */
const SEEDS_PER_BOOK = 1000;

/** Hard sudokus are slow to make, so a new title or page size must not make them again. */
const madeSudokus = new Map<string, Sudoku>();
const MAX_MADE_SUDOKUS = 1000;

/**
 * Draws the inside of the book and checks it against the KDP rules. The same input
 * always gives the same pages. Word searches, scrambles, missing vowels and hangman need words, number searches may have numbers, crosswords need answers with
 * clues, and cryptograms need texts. A book with facing drawings needs one for each page of puzzles.
 */
export async function makeInterior(
  settings: PrintSettings, text: TitleText, content: PuzzleContent = [],
  { onProgress = () => {}, drawings }: { onProgress?: OnProgress; drawings?: DrawingSource | undefined } = {},
): Promise<PrintFile & { pageCount: number }> {
  const { facingDrawings, trim, paper } = settings;
  if (facingDrawings && !drawings) throw new Error('This book has a drawing beside each page of puzzles, but no drawings were given.');
  const problems: string[][] = [];
  const pdf = await drawInterior(settings, text, createPages(settings, content, onProgress), drawings && (async (index) => {
    const drawing = await drawings(index);
    problems.push(drawing.problems);
    return drawing;
  }));
  const file = await readPdf(pdf);
  const format = { trim, paper, bleed: hasBleed(settings) };
  const pageCount = file.pages.length;
  const checks = checkInterior(file, { ...format, author: settings.author }, text);
  if (facingDrawings) checks.push(...checkDrawings(await readImages(pdf), format, pageCount, problems));
  return { pdf, pageCount, checks };
}

/**
 * The title page, the how-to page, the first page of puzzles and their solutions, exactly as in the finished book.
 * Without drawings, the page beside the puzzles is empty.
 * Fast enough to draw again whenever a setting changes. It is not checked, so it is not for upload.
 */
export function makePreview(
  settings: PrintSettings, text: TitleText, content: PuzzleContent = [], drawings?: DrawingSource,
): Promise<Uint8Array> {
  const puzzles = Math.min('puzzlesPerPage' in settings ? settings.puzzlesPerPage ?? 1 : 1, settings.puzzles);
  const firstPage = createPages({ ...settings, puzzles }, content.slice(0, puzzles) as PuzzleContent, () => {});
  // The margins depend on the length of the whole book, so the real settings are used here.
  return drawInterior(settings, text, firstPage, drawings);
}

/** Draws the cover for a finished interior, whose page count decides the width of the spine. */
export async function makeCover(
  settings: PrintSettings | ColoringSettings, text: CoverText, pageCount: number, design: CoverDesign & CoverArt = {},
): Promise<PrintFile> {
  const { pdf, leftOut } = settings.cover
    ? await drawTemplateCover(settings, settings.cover, text, pageCount, design)
    : { pdf: await drawCover(settings, text, pageCount, design), leftOut: [] };
  const checks = checkCover(await readPdf(pdf), await readImages(pdf), settings, text, pageCount);
  if (leftOut.length > 0) checks.push(missingParts(leftOut));
  return { pdf, checks };
}

/** How many words are marked in the puzzle on the cover. */
const FOUND_WORDS = 5;

/** The first puzzle of the book, for the front of a cover with a template. Only grids of letters or digits have one. */
export function coverPuzzle(settings: PrintSettings, content: PuzzleContent = []): CoverPuzzle | undefined {
  if (settings.kind !== 'word-search' && settings.kind !== 'number-search') return undefined;
  const { puzzle } = createSearches({ ...settings, puzzles: 1 }, searchLists({ ...settings, puzzles: 1 }, content.slice(0, 1)), () => {})[0]!;
  return { rows: puzzle.rows, shape: settings.shape, found: puzzle.placements.slice(0, FOUND_WORDS) };
}

function createPages(settings: PrintSettings, content: PuzzleContent, onProgress: OnProgress): PuzzlePages {
  if (settings.kind === 'word-search' || settings.kind === 'number-search') {
    return wordSearchPages(settings, createSearches(settings, searchLists(settings, content), onProgress));
  }
  if (settings.kind === 'word-scramble' || settings.kind === 'missing-vowels' || settings.kind === 'hangman') {
    const lists = content.map((item) => ('words' in item ? item : { title: item.title, words: [] }));
    const puzzles = createWordTasks(settings, lists, onProgress);
    return settings.kind === 'hangman' ? hangmanPages(settings, puzzles) : wordListPages(settings, puzzles);
  }
  if (settings.kind === 'crossword') {
    const lists = content.map((item) => ('clues' in item ? item : { title: item.title, clues: [] }));
    return crosswordPages(settings, createCrosswords(settings, lists, onProgress));
  }
  if (settings.kind === 'cryptogram') {
    const texts = content.map((item) => ('text' in item ? item : { title: item.title, text: '' }));
    return cryptogramPages(settings, createCryptograms(settings, texts, onProgress));
  }

  const { puzzles, difficulty, seed } = settings;
  if (settings.kind === 'connect-dots') {
    const pictures = createConnectDots({ difficulty, count: puzzles, seed });
    onProgress(puzzles, puzzles);
    return connectDotsPages(settings, pictures);
  }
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
function searchLists(settings: WordSearchSettings | NumberSearchSettings, content: PuzzleContent): PuzzleWords[] {
  if (settings.kind === 'number-search' && content.length === 0) {
    return Array.from({ length: settings.puzzles }, (_, index) =>
      ({ title: 'Number Search', words: makeNumbers(settings, settings.seed * SEEDS_PER_BOOK + index) }));
  }
  return content.map((item) => ('words' in item ? item : { title: item.title, words: [] }));
}

function createSearches(
  { kind, puzzles, wordsPerPuzzle, gridSize, difficulty, seed, shape, layoutVersion }: WordSearchSettings | NumberSearchSettings, lists: readonly PuzzleWords[],
  onProgress: OnProgress,
): { title: string; puzzle: ReturnType<typeof createWordSearch> }[] {
  checkListCount(lists, puzzles);
  return lists.map(({ title, words }, index) =>
    forPuzzle(index, () => {
      checkWordCount(words, wordsPerPuzzle);
      const create = kind === 'number-search' ? createNumberSearch : createWordSearch;
      const puzzle = create({ words, size: gridSize, difficulty, seed: seed + index, shape, isBalanced: layoutVersion !== undefined });
      onProgress(index + 1, puzzles);
      return { title, puzzle };
    }),
  );
}

const CREATE_TASKS = { 'word-scramble': createWordScramble, 'missing-vowels': createMissingVowels, hangman: createHangman };

function createWordTasks(
  { kind, puzzles, wordsPerPuzzle, difficulty, seed }: WordScrambleSettings | MissingVowelsSettings | HangmanSettings, lists: readonly PuzzleWords[], onProgress: OnProgress,
): TitledList[] {
  checkListCount(lists, puzzles);
  return lists.map(({ title, words }, index) =>
    forPuzzle(index, () => {
      checkWordCount(words, wordsPerPuzzle);
      const puzzle = CREATE_TASKS[kind]({ words, difficulty, seed: seed * SEEDS_PER_BOOK + index });
      onProgress(index + 1, puzzles);
      return { title, puzzle };
    }),
  );
}

function checkWordCount(words: readonly string[], limit: number): void {
  if (words.length === 0) throw new Error('This puzzle has no words.');
  if (words.length > limit) throw new Error(`This puzzle has ${words.length} words. The limit is ${limit}.`);
}

/** Lists may hold spare entries: the ones that fit together best are used. */
function createCrosswords(
  { puzzles, wordsPerPuzzle, gridSize, seed }: CrosswordSettings, lists: readonly PuzzleClues[], onProgress: OnProgress,
): { title: string; puzzle: ReturnType<typeof createCrossword> }[] {
  checkListCount(lists, puzzles);
  return lists.map(({ title, clues }, index) =>
    forPuzzle(index, () => {
      if (clues.length < 2) throw new Error('A crossword needs at least two answers.');
      const count = Math.min(wordsPerPuzzle, clues.length);
      const puzzle = createCrossword({ entries: clues, count, maxSize: gridSize, seed: seed + index });
      onProgress(index + 1, puzzles);
      return { title, puzzle };
    }),
  );
}

function createCryptograms(
  { puzzles, difficulty, seed }: CryptogramSettings, texts: readonly PuzzleText[], onProgress: OnProgress,
): { title: string; puzzle: Cryptogram }[] {
  checkListCount(texts, puzzles);
  return texts.map(({ title, text }, index) =>
    forPuzzle(index, () => {
      const problem = findTextProblem(text);
      if (problem) throw new Error(`This text ${problem}.`);
      const puzzle = createCryptogram({ text, given: GIVEN_LETTERS[difficulty], seed: seed * SEEDS_PER_BOOK + index });
      onProgress(index + 1, puzzles);
      return { title, puzzle };
    }),
  );
}

function checkListCount(lists: PuzzleContent, puzzles: number): void {
  if (lists.length === puzzles) return;
  throw new Error(`The settings ask for ${puzzles} puzzles, but there are ${lists.length} lists.`);
}
