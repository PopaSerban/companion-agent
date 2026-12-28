import { generate, solve } from 'sudoku-core';
import type { Difficulty } from './difficulty.ts';

/** Nine rows of nine digits. An empty cell is null. */
export type Sudoku = { clues: (number | null)[][]; solution: number[][] };

const SIZE = 9;
/** sudoku-core rates a puzzle by the hardest technique a person needs to solve it. */
const LEVELS = { easy: 'L2', medium: 'L3', hard: 'L5' } as const satisfies Record<Difficulty, string>;

/** A sudoku with exactly one solution that needs no guessing. The same seed gives the same puzzle. */
export function createSudoku({ difficulty, seed }: { difficulty: Difficulty; seed: number }): Sudoku {
  const clues = generate(LEVELS[difficulty], { seed });
  const { board } = solve(clues);
  if (!board?.every((digit) => digit !== null)) throw new Error('The sudoku could not be solved.');
  return { clues: toRows(clues), solution: toRows(board) };
}

function toRows<T>(cells: readonly T[]): T[][] {
  return Array.from({ length: SIZE }, (_, row) => cells.slice(row * SIZE, (row + 1) * SIZE));
}
