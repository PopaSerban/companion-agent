import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIFFICULTIES } from '../src/puzzles/difficulty.ts';
import { createSudoku } from '../src/puzzles/sudoku.ts';

type Grid = (number | null)[][];

/** A plain search that shares no code with the generator. Stops at two solutions. */
function findSolutions(grid: Grid, found: Grid[] = []): Grid[] {
  let best: { row: number; column: number; digits: number[] } | undefined;
  grid.forEach((cells, row) => cells.forEach((cell, column) => {
    if (cell !== null) return;
    const digits = [1, 2, 3, 4, 5, 6, 7, 8, 9].filter((digit) => fits(grid, row, column, digit));
    if (!best || digits.length < best.digits.length) best = { row, column, digits };
  }));
  if (!best) return [...found, grid.map((cells) => [...cells])];
  const { row, column, digits } = best;
  for (const digit of digits) {
    if (found.length > 1) break;
    grid[row]![column] = digit;
    found = findSolutions(grid, found);
    grid[row]![column] = null;
  }
  return found;
}

function fits(grid: Grid, row: number, column: number, digit: number): boolean {
  const boxRow = row - (row % 3);
  const boxColumn = column - (column % 3);
  return !Array.from({ length: 9 }, (_, i) => [
    grid[row]![i], grid[i]![column], grid[boxRow + Math.floor(i / 3)]![boxColumn + (i % 3)],
  ]).flat().includes(digit);
}

test('every sudoku has exactly one solution, and it is the printed one', () => {
  for (const difficulty of DIFFICULTIES) {
    for (let seed = 1; seed <= 5; seed++) {
      const { clues, solution } = createSudoku({ difficulty, seed });
      assert.deepEqual(findSolutions(clues.map((row) => [...row])), [solution], `${difficulty}, seed ${seed}`);
    }
  }
});

test('the same seed gives the same sudoku, another seed a different one', () => {
  const create = (seed: number) => createSudoku({ difficulty: 'medium', seed });
  assert.deepEqual(create(7), create(7));
  assert.notDeepEqual(create(7).clues, create(8).clues);
});
