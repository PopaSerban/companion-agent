import { createRandom, pick, type Random } from '../random.ts';
import { toLetters } from '../words/letters.ts';
import type { Cell } from './word-search.ts';

export type CrosswordEntry = { answer: string; clue: string };
export type PlacedEntry = CrosswordEntry & { number: number; start: Cell };

export type Crossword = {
  /** The letter of each cell, by row and column. Empty cells are null. */
  rows: (string | null)[][];
  across: PlacedEntry[];
  down: PlacedEntry[];
};

export type CrosswordOptions = {
  /** May hold spare entries. Only the ones that fit together best are used. */
  entries: readonly CrosswordEntry[];
  /** How many entries the puzzle needs. */
  count: number;
  /** The most cells per side. The finished grid is often smaller. */
  maxSize: number;
  seed: number;
};

type Direction = 'across' | 'down';
type Spot = Cell & { direction: Direction };
type Word = { entry: CrosswordEntry; letters: string };
type Placed = Word & Spot;
type Square = { letter: string; across: boolean; down: boolean };

const LAYOUTS = 30;
/** A tight list may need many more tries before one layout holds every word. */
const MAX_LAYOUTS = 600;

/**
 * Joins the answers into one crossword. The best of several layouts wins: the one with the most
 * crossings, then the smallest. Based on the scoring in github.com/MichaelWehar/Crossword-Layout-Generator.
 */
export function createCrossword({ entries, count, maxSize, seed }: CrosswordOptions): Crossword {
  const random = createRandom(seed);
  const words = entries.map((entry) => ({ entry, letters: toLetters(entry.answer) }));
  let best: Layout | undefined;
  let most = 0;
  for (let attempt = 0; attempt < LAYOUTS || (!best && attempt < MAX_LAYOUTS); attempt++) {
    const layout = joinWords(words, count, maxSize, random);
    most = Math.max(most, layout.placed.length);
    if (layout.placed.length === count && (!best || layout.score > best.score)) best = layout;
  }
  if (!best) {
    throw new Error(
      `Only ${most} of ${count} words can be joined in a grid of ${maxSize} × ${maxSize}. ` +
        'Add words that share letters, use a larger grid or use fewer words.',
    );
  }
  const crossword = numberEntries(best);
  const problems = findCrosswordProblems(crossword);
  if (problems.length > 0) throw new Error(`The crossword is not correct: ${problems.join('; ')}.`);
  return crossword;
}

/** Reads the finished grid like a solver would. An empty list means that everything is right. */
export function findCrosswordProblems({ rows, across, down }: Crossword): string[] {
  const problems: string[] = [];
  const columns = (rows[0] ?? []).map((_, column) => rows.map((cells) => cells[column]!));
  for (const [direction, entries, lines] of [['across', across, rows], ['down', down, columns]] as const) {
    const inGrid = lines.flatMap((cells, line) =>
      [...cells.map((letter) => letter ?? ' ').join('').matchAll(/\S{2,}/g)].map(({ 0: letters, index }) =>
        direction === 'across' ? `${letters} at ${line},${index}` : `${letters} at ${index},${line}`));
    const inClues = entries.map(({ answer, start }) => `${toLetters(answer)} at ${start.row},${start.column}`);
    problems.push(
      ...inGrid.filter((word) => !inClues.includes(word)).map((word) => `${word} has no clue ${direction}`),
      ...inClues.filter((word) => !inGrid.includes(word)).map((word) => `${word} is not in the grid ${direction}`),
    );
  }
  if (!isConnected(rows)) problems.push('some words do not connect with the others');
  return problems;
}

function isConnected(rows: Crossword['rows']): boolean {
  const cells = rows.flatMap((letters, row) => letters.flatMap((letter, column) => (letter === null ? [] : [{ row, column }])));
  const reached = new Set<string>();
  const waiting = cells.slice(0, 1);
  for (let cell = waiting.pop(); cell; cell = waiting.pop()) {
    const { row, column } = cell;
    if (typeof rows[row]?.[column] !== 'string' || reached.has(`${row},${column}`)) continue;
    reached.add(`${row},${column}`);
    waiting.push({ row: row - 1, column }, { row: row + 1, column }, { row, column: column - 1 }, { row, column: column + 1 });
  }
  return reached.size === cells.length;
}

type Layout = { placed: Placed[]; score: number };

/** Starts with one word and keeps adding the word that crosses the most others. */
function joinWords(words: readonly Word[], count: number, maxSize: number, random: Random): Layout {
  const board = new Board(maxSize);
  const usable = words.filter(({ letters }) => letters.length <= maxSize);
  if (usable.length === 0) return { placed: [], score: 0 };

  const waiting = new Set(usable);
  let next: Placed | undefined = {
    ...pick(usable, random), row: maxSize, column: maxSize, direction: random() < 0.5 ? 'across' : 'down',
  };
  while (next) {
    board.place(next);
    waiting.delete([...waiting].find(({ letters }) => letters === next!.letters)!);
    if (board.placed.length === count) break;

    let bestScore = -Infinity;
    next = undefined;
    for (const word of waiting) {
      for (const spot of board.findSpots(word.letters)) {
        // The random part makes the layouts differ.
        const score = board.rate(word.letters, spot) + random();
        if (score > bestScore) [bestScore, next] = [score, { ...word, ...spot }];
      }
    }
  }
  return { placed: board.placed, score: board.crossings - board.longestSide / maxSize };
}

/** The words placed so far. The first one lies in the middle, so the grid can grow to every side. */
class Board {
  readonly placed: Placed[] = [];
  crossings = 0;
  readonly #maxSize: number;
  readonly #squares: (Square | undefined)[][];
  #top = Infinity;
  #left = Infinity;
  #bottom = -Infinity;
  #right = -Infinity;

  constructor(maxSize: number) {
    this.#maxSize = maxSize;
    this.#squares = Array.from({ length: maxSize * 3 + 1 }, () => []);
  }

  get longestSide(): number {
    return Math.max(this.#bottom - this.#top, this.#right - this.#left) + 1;
  }

  place(word: Placed): void {
    cellsOf(word.letters, word).forEach(({ row, column }, index) => {
      const square = (this.#squares[row]![column] ??= { letter: word.letters[index]!, across: false, down: false });
      if (square.across || square.down) this.crossings++;
      square[word.direction] = true;
      this.#top = Math.min(this.#top, row);
      this.#left = Math.min(this.#left, column);
      this.#bottom = Math.max(this.#bottom, row);
      this.#right = Math.max(this.#right, column);
    });
    this.placed.push(word);
  }

  /** Every place where the word crosses at least one other word and touches no word beside it. */
  findSpots(letters: string): Spot[] {
    const spots: Spot[] = [];
    for (let row = this.#top; row <= this.#bottom; row++) {
      for (let column = this.#left; column <= this.#right; column++) {
        const square = this.#squares[row]![column];
        if (!square || (square.across && square.down)) continue;
        const direction = square.across ? 'down' : 'across';
        for (let index = letters.indexOf(square.letter); index >= 0; index = letters.indexOf(square.letter, index + 1)) {
          const spot = direction === 'down'
            ? { row: row - index, column, direction } as const
            : { row, column: column - index, direction } as const;
          if (this.#fits(letters, spot)) spots.push(spot);
        }
      }
    }
    return spots;
  }

  /** Crossings count most. Long words go early, while there is room, and the grid should grow little. */
  rate(letters: string, spot: Spot): number {
    const crossings = cellsOf(letters, spot).filter(({ row, column }) => this.#squares[row]![column]).length;
    const { height, width } = this.#sizeWith(letters, spot);
    const growth = height - (this.#bottom - this.#top + 1) + width - (this.#right - this.#left + 1);
    return crossings * 3 + (letters.length - growth) / 2;
  }

  #fits(letters: string, spot: Spot): boolean {
    const { height, width } = this.#sizeWith(letters, spot);
    if (height > this.#maxSize || width > this.#maxSize) return false;

    const isDown = spot.direction === 'down';
    const isTaken = (row: number, column: number) => this.#squares[row]?.[column] !== undefined;
    const cells = cellsOf(letters, spot);
    const last = cells.at(-1)!;
    if (isDown ? isTaken(spot.row - 1, spot.column) || isTaken(last.row + 1, last.column)
      : isTaken(spot.row, spot.column - 1) || isTaken(last.row, last.column + 1)) return false;

    return cells.every(({ row, column }, index) => {
      const square = this.#squares[row]?.[column];
      if (square) return square.letter === letters[index] && !square[spot.direction];
      return isDown ? !isTaken(row, column - 1) && !isTaken(row, column + 1) : !isTaken(row - 1, column) && !isTaken(row + 1, column);
    });
  }

  #sizeWith(letters: string, { row, column, direction }: Spot): { height: number; width: number } {
    const lastRow = direction === 'down' ? row + letters.length - 1 : row;
    const lastColumn = direction === 'across' ? column + letters.length - 1 : column;
    return {
      height: Math.max(this.#bottom, lastRow) - Math.min(this.#top, row) + 1,
      width: Math.max(this.#right, lastColumn) - Math.min(this.#left, column) + 1,
    };
  }
}

/** Cuts off the empty sides and numbers the first cells from left to right, row by row. */
function numberEntries({ placed }: Layout): Crossword {
  const top = Math.min(...placed.map(({ row }) => row));
  const left = Math.min(...placed.map(({ column }) => column));
  const words = placed.map((word) => ({ ...word, row: word.row - top, column: word.column - left }));
  const cells = words.flatMap((word) => cellsOf(word.letters, word).map((cell, index) => ({ ...cell, letter: word.letters[index]! })));
  const height = Math.max(...cells.map(({ row }) => row)) + 1;
  const width = Math.max(...cells.map(({ column }) => column)) + 1;
  const rows = Array.from({ length: height }, () => Array<string | null>(width).fill(null));
  for (const { row, column, letter } of cells) rows[row]![column] = letter;

  const starts = [...new Set(words.map(({ row, column }) => row * width + column))].sort((a, b) => a - b);
  const entriesOf = (direction: Direction) =>
    words
      .filter((word) => word.direction === direction)
      .map(({ entry, row, column }) => ({ ...entry, number: starts.indexOf(row * width + column) + 1, start: { row, column } }))
      .sort((a, b) => a.number - b.number);
  return { rows, across: entriesOf('across'), down: entriesOf('down') };
}

function cellsOf(letters: string, { row, column, direction }: Spot): Cell[] {
  return Array.from({ length: letters.length }, (_, index) =>
    direction === 'down' ? { row: row + index, column } : { row, column: column + index });
}
