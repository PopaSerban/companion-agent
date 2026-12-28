import { createRandom, pick, shuffle, type Random } from '../random.ts';
import { BLOCKED_IN_GRID } from '../words/blocked.ts';
import type { Difficulty } from './difficulty.ts';
import { shapeCells, type Shape } from './shapes.ts';
import { readsEitherWay, toLetters } from '../words/letters.ts';

export type Cell = { row: number; column: number };
export type Placement = { word: string; start: Cell; end: Cell };

export type WordSearch = {
  /** One string of letters per row, with a space for each cell outside the shape. */
  rows: string[];
  placements: Placement[];
};

export type WordSearchOptions = {
  words: readonly string[];
  size: number;
  difficulty: Difficulty;
  seed: number;
  /** Without one, the letters fill the whole square. */
  shape?: Shape | undefined;
};

type Direction = { rowStep: number; columnStep: number };
type Grid = (string | undefined)[][];

const RIGHT = { rowStep: 0, columnStep: 1 };
const DOWN = { rowStep: 1, columnStep: 0 };
const DOWN_RIGHT = { rowStep: 1, columnStep: 1 };
const UP_RIGHT = { rowStep: -1, columnStep: 1 };
const FORWARD = [RIGHT, DOWN, DOWN_RIGHT, UP_RIGHT];
const ALL_DIRECTIONS = [...FORWARD, ...FORWARD.map(reverse)];

const DIRECTIONS: Record<Difficulty, Direction[]> = {
  easy: [RIGHT, DOWN],
  medium: FORWARD,
  hard: ALL_DIRECTIONS,
};

const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
/** Stands for a cell outside the shape. */
export const OUTSIDE = ' ';
const MAX_LAYOUTS = 200;
const MAX_FILL_REPAIRS = 200;

/**
 * Builds a grid in which every word can be found in exactly one place and
 * the filler letters spell no blocked word.
 */
export function createWordSearch({ words, size, difficulty, seed, shape }: WordSearchOptions): WordSearch {
  const random = createRandom(seed);
  for (let attempt = 0; attempt < MAX_LAYOUTS; attempt++) {
    const layout = placeWords(words, emptyGrid(size, shape), DIRECTIONS[difficulty], random);
    const rows = layout && fillGrid(layout.grid, words, random);
    if (rows) return { rows, placements: layout.placements };
  }
  throw new Error(
    `Could not place ${words.length} words in a ${size} × ${size} ${shape ?? 'grid'}. Use a larger grid or fewer words.`,
  );
}

/** Every place where the letters appear, in any of the eight directions. */
export function findOccurrences(rows: readonly string[], letters: string): Cell[][] {
  const occurrences = new Map<string, Cell[]>();
  for (let row = 0; row < rows.length; row++) {
    for (let column = 0; column < (rows[row]?.length ?? 0); column++) {
      if (rows[row]?.[column] !== letters[0]) continue;
      for (const direction of ALL_DIRECTIONS) {
        const cells = cellsFrom({ row, column }, direction, letters.length);
        if (!cells.every((cell, index) => rows[cell.row]?.[cell.column] === letters[index])) continue;
        // A palindrome reads the same from both ends but is still one place.
        const key = cells.map(cellKey).sort().join(' ');
        occurrences.set(key, cells);
      }
    }
  }
  return [...occurrences.values()];
}

/** Cells outside the shape hold a space, which no word can cross. */
function emptyGrid(size: number, shape?: Shape): Grid {
  if (!shape) return Array.from({ length: size }, () => Array(size).fill(undefined));
  return shapeCells(shape, size).map((cells) => cells.map((inside) => (inside ? undefined : OUTSIDE)));
}

function placeWords(
  words: readonly string[],
  grid: Grid,
  directions: readonly Direction[],
  random: Random,
): { grid: Grid; placements: Placement[] } | undefined {
  const placements = new Map<string, Placement>();
  const longestFirst = [...words].sort((a, b) => toLetters(b).length - toLetters(a).length);

  for (const word of longestFirst) {
    const letters = toLetters(word);
    const cells = findSpot(grid, letters, directions, random);
    const start = cells?.[0];
    const end = cells?.at(-1);
    if (!cells || !start || !end) return undefined;
    cells.forEach(({ row, column }, index) => {
      grid[row]![column] = letters[index];
    });
    placements.set(word, { word, start, end });
  }
  return { grid, placements: words.map((word) => placements.get(word)!) };
}

function findSpot(
  grid: Grid,
  letters: string,
  directions: readonly Direction[],
  random: Random,
): Cell[] | undefined {
  const positions = grid.flatMap((cells, row) => cells.map((_, column) => ({ row, column })));
  const shuffledPositions = shuffle(positions, random);

  // Trying one direction at a time keeps a fair mix of directions in the grid.
  for (const direction of shuffle(directions, random)) {
    for (const position of shuffledPositions) {
      const cells = cellsFrom(position, direction, letters.length);
      const fits = cells.every(({ row, column }, index) => {
        const line = grid[row];
        if (!line || column < 0 || column >= line.length) return false;
        return line[column] === undefined || line[column] === letters[index];
      });
      if (fits) return cells;
    }
  }
  return undefined;
}

/** Fills the empty cells, redrawing the ones that spell something they should not. */
function fillGrid(grid: Grid, words: readonly string[], random: Random): string[] | undefined {
  const isFiller = ({ row, column }: Cell) => grid[row]?.[column] === undefined;
  // Letters from the words themselves make the filler harder to tell apart.
  const fillerLetters = [...ALPHABET, ...words.flatMap((word) => [...toLetters(word)])];
  const filled = grid.map((cells) => cells.map((letter) => letter ?? pick(fillerLetters, random)));
  // "Classic" may stay in the grid, although it contains a blocked word.
  const blockedWords = BLOCKED_IN_GRID.filter(
    (blocked) => !words.some((word) => readsEitherWay(toLetters(word), blocked)),
  );

  for (let repair = 0; repair < MAX_FILL_REPAIRS; repair++) {
    const rows = filled.map((cells) => cells.join(''));
    const extraWords = words.flatMap((word) => {
      const occurrences = findOccurrences(rows, toLetters(word));
      return occurrences.length > 1 ? occurrences : [];
    });
    const unwanted = [...extraWords, ...blockedWords.flatMap((word) => findOccurrences(rows, word))];
    if (unwanted.length === 0) return rows;

    const fillerToRedraw = unwanted
      .map((cells) => cells.filter(isFiller))
      .filter((cells) => cells.length > 0);
    // Only the placed words are to blame, so this layout cannot be repaired.
    if (fillerToRedraw.length === 0) return undefined;
    for (const cells of fillerToRedraw) {
      const { row, column } = pick(cells, random);
      filled[row]![column] = pick(ALPHABET, random);
    }
  }
  return undefined;
}

function cellsFrom(start: Cell, { rowStep, columnStep }: Direction, length: number): Cell[] {
  return Array.from({ length }, (_, index) => ({
    row: start.row + rowStep * index,
    column: start.column + columnStep * index,
  }));
}

function reverse({ rowStep, columnStep }: Direction): Direction {
  return { rowStep: -rowStep, columnStep: -columnStep };
}

function cellKey({ row, column }: Cell): string {
  return `${row},${column}`;
}
