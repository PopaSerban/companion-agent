import { createRandom, pick, shuffle, type Random } from '../random.ts';
import { BLOCKED_IN_GRID, BLOCKED_NUMBERS } from '../words/blocked.ts';
import type { Difficulty } from './difficulty.ts';
import { shapeCells, type Shape } from './shapes.ts';
import { readsEitherWay, toDigits, toLetters } from '../words/letters.ts';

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
  /** About as many words across as down and diagonally. Changes the grid that a seed gives. */
  isBalanced?: boolean;
};

type Direction = { rowStep: number; columnStep: number };
type Grid = (string | undefined)[][];
type Layout = { grid: Grid; placements: Placement[] };
const AXES = ['across', 'down', 'diagonal'] as const;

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

/** What the cells hold, and what must not appear among the filler. */
type Signs = { toSigns: (entry: string) => string; filler: readonly string[]; blocked: readonly string[] };
const LETTERS: Signs = { toSigns: toLetters, filler: [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'], blocked: BLOCKED_IN_GRID };
const DIGITS: Signs = { toSigns: toDigits, filler: [...'0123456789'], blocked: BLOCKED_NUMBERS };
/** Stands for a cell outside the shape. */
export const OUTSIDE = ' ';
const MAX_LAYOUTS = 200;
const MAX_FILL_REPAIRS = 200;
/** Long words fit in few places, so an even mix of directions can take several tries. */
const BALANCE_TRIES = 40;
const MAX_BALANCE_FAILURES = 5;

/**
 * Builds a grid in which every word can be found in exactly one place and
 * the filler letters spell no blocked word.
 */
export function createWordSearch(options: WordSearchOptions): WordSearch {
  return createGrid(options, LETTERS);
}

/** The same puzzle with digits. A number may be written with spaces or separators. */
export function createNumberSearch(options: WordSearchOptions): WordSearch {
  return createGrid(options, DIGITS);
}

function createGrid({ words, size, difficulty, seed, shape, isBalanced = false }: WordSearchOptions, signs: Signs): WordSearch {
  const random = createRandom(seed);
  // Each stands for many tries. A tight grid then takes any mix of directions, or soon turns out to be too small.
  let failures = 0;
  for (let attempt = 0; attempt < MAX_LAYOUTS; attempt++) {
    const tryBalance = isBalanced && failures < MAX_BALANCE_FAILURES;
    const place = () => placeWords(words, emptyGrid(size, shape), DIRECTIONS[difficulty], signs, random, tryBalance);
    const layout = tryBalance ? mostEven(place) : place();
    if (tryBalance && !layout) failures++;
    const rows = layout && fillGrid(layout.grid, words, signs, random);
    if (rows) return { rows, placements: layout.placements };
  }
  const entries = signs === DIGITS ? 'numbers' : 'words';
  throw new Error(`Could not place ${words.length} ${entries} in a ${size} × ${size} ${shape ?? 'grid'}. Use a larger grid or fewer ${entries}.`);
}

/** Reads the finished grid line by line, without using the code that made it. */
export function findGridProblems({ rows, placements }: WordSearch, toSigns: (entry: string) => string): string[] {
  const size = Math.max(rows.length, ...rows.map((row) => row.length));
  const at = (row: number, column: number) => rows[row]?.[column] ?? OUTSIDE;
  const steps = Array.from({ length: size }, (_, index) => index);
  const starts = Array.from({ length: size * 3 }, (_, index) => index - size);
  const lines = [
    ...steps.map((row) => steps.map((column) => at(row, column)).join('')),
    ...steps.map((column) => steps.map((row) => at(row, column)).join('')),
    ...starts.map((start) => steps.map((row) => at(row, start + row)).join('')),
    ...starts.map((start) => steps.map((row) => at(row, start - row)).join('')),
  ];
  return placements.flatMap(({ word, start, end }) => {
    const signs = toSigns(word);
    const reversed = [...signs].reverse().join('');
    // A palindrome reads the same from both ends but is still one place.
    const ways = new Set([signs, reversed]);
    const count = [...ways].reduce((sum, way) => sum + lines.reduce((inLine, line) => inLine + countIn(line, way), 0), 0);
    const ends = at(start.row, start.column) + at(end.row, end.column);
    return [
      ...(count === 1 ? [] : [`"${word}" is in the grid ${count} times`]),
      ...(ends === signs[0]! + signs.at(-1)! ? [] : [`the solution of "${word}" is in the wrong place`]),
    ];
  });
}

/** Also counts places that overlap, such as 121 in 12121. */
function countIn(line: string, part: string): number {
  let count = 0;
  for (let at = line.indexOf(part); at !== -1; at = line.indexOf(part, at + 1)) count++;
  return count;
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
  { toSigns }: Signs,
  random: Random,
  isBalanced: boolean,
): Layout | undefined {
  const placements = new Map<string, Placement>();
  const used: Direction[] = [];
  const longestFirst = [...words].sort((a, b) => toSigns(b).length - toSigns(a).length);

  for (const word of longestFirst) {
    const letters = toSigns(word);
    const cells = findSpot(grid, letters, directions, random, isBalanced ? used : undefined);
    const start = cells?.[0];
    const end = cells?.at(-1);
    if (!cells || !start || !end) return undefined;
    cells.forEach(({ row, column }, index) => {
      grid[row]![column] = letters[index];
    });
    placements.set(word, { word, start, end });
    used.push(directionOf(start, end));
  }
  return { grid, placements: words.map((word) => placements.get(word)!) };
}

function mostEven(place: () => Layout | undefined): Layout | undefined {
  let best: { layout: Layout; most: number } | undefined;
  for (let attempt = 0; attempt < BALANCE_TRIES; attempt++) {
    const layout = place();
    if (!layout) continue;
    const axes = layout.placements.map(({ start, end }) => axisOf(directionOf(start, end)));
    const most = Math.max(...axes.map((axis) => axes.filter((other) => other === axis).length));
    if (!best || most < best.most) best = { layout, most };
    if (most <= Math.ceil(axes.length / AXES.length)) break;
  }
  return best?.layout;
}

/** By axis first, so that the two diagonals do not count double. */
function leastUsedFirst(directions: readonly Direction[], used: readonly Direction[]): Direction[] {
  const onAxis = (direction: Direction) => used.filter((other) => axisOf(other) === axisOf(direction)).length;
  const same = (direction: Direction) =>
    used.filter(({ rowStep, columnStep }) => rowStep === direction.rowStep && columnStep === direction.columnStep).length;
  return [...directions].sort((a, b) => onAxis(a) - onAxis(b) || same(a) - same(b));
}

function axisOf({ rowStep, columnStep }: Direction): (typeof AXES)[number] {
  return rowStep === 0 ? 'across' : columnStep === 0 ? 'down' : 'diagonal';
}

function directionOf(start: Cell, end: Cell): Direction {
  return { rowStep: Math.sign(end.row - start.row), columnStep: Math.sign(end.column - start.column) };
}

/** With the directions of the words before it, those that were used least are tried first. */
function findSpot(
  grid: Grid,
  letters: string,
  directions: readonly Direction[],
  random: Random,
  used?: readonly Direction[],
): Cell[] | undefined {
  const positions = grid.flatMap((cells, row) => cells.map((_, column) => ({ row, column })));
  const shuffledPositions = shuffle(positions, random);
  const shuffledDirections = shuffle(directions, random);

  // Trying one direction at a time keeps a fair mix of directions in the grid.
  for (const direction of used ? leastUsedFirst(shuffledDirections, used) : shuffledDirections) {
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
function fillGrid(grid: Grid, words: readonly string[], { toSigns, filler, blocked }: Signs, random: Random): string[] | undefined {
  const isFiller = ({ row, column }: Cell) => grid[row]?.[column] === undefined;
  // Letters from the words themselves make the filler harder to tell apart.
  const fillerLetters = [...filler, ...words.flatMap((word) => [...toSigns(word)])];
  const filled = grid.map((cells) => cells.map((letter) => letter ?? pick(fillerLetters, random)));
  // "Classic" may stay in the grid, although it contains a blocked word.
  const blockedWords = blocked.filter(
    (unwanted) => !words.some((word) => readsEitherWay(toSigns(word), unwanted)),
  );

  for (let repair = 0; repair < MAX_FILL_REPAIRS; repair++) {
    const rows = filled.map((cells) => cells.join(''));
    const extraWords = words.flatMap((word) => {
      const occurrences = findOccurrences(rows, toSigns(word));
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
      filled[row]![column] = pick(filler, random);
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
