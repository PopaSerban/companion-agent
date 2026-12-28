import { createRandom, pick } from '../random.ts';
import type { Difficulty } from './difficulty.ts';
import type { Cell } from './word-search.ts';

/** A square maze from the top left cell to the bottom right cell. */
export type Maze = {
  size: number;
  /** Whether a cell has a wall on its right side, by row and column. */
  rightWalls: boolean[][];
  /** Whether a cell has a wall below it, by row and column. */
  bottomWalls: boolean[][];
  /** Every cell on the way from start to end. */
  path: Cell[];
};

/** Cells per side. */
export const MAZE_SIZES: Record<Difficulty, number> = { easy: 15, medium: 25, hard: 35 };

/**
 * Carves a maze by walking to random unvisited cells and stepping back at dead ends.
 * Every cell is entered once, so there is exactly one way between any two cells.
 */
export function createMaze({ size, seed }: { size: number; seed: number }): Maze {
  const random = createRandom(seed);
  const allWalls = () => Array.from({ length: size }, () => Array<boolean>(size).fill(true));
  const maze = { size, rightWalls: allWalls(), bottomWalls: allWalls() };
  const visited = allWalls().map((row) => row.map(() => false));
  const end = { row: size - 1, column: size - 1 };

  const trail: Cell[] = [{ row: 0, column: 0 }];
  visited[0]![0] = true;
  let path: Cell[] = [];
  for (let current = trail.at(-1); current; current = trail.at(-1)) {
    const unvisited = neighbors(current, size).filter(({ row, column }) => !visited[row]![column]);
    if (unvisited.length === 0) {
      trail.pop();
      continue;
    }
    const next = pick(unvisited, random);
    removeWall(maze, current, next);
    visited[next.row]![next.column] = true;
    trail.push(next);
    // The trail holds no dead ends, so on arrival it is the solution.
    if (next.row === end.row && next.column === end.column) path = [...trail];
  }
  return { ...maze, path };
}

/** The cells next to this one, inside the maze. */
export function neighbors({ row, column }: Cell, size: number): Cell[] {
  return [
    { row: row - 1, column }, { row: row + 1, column }, { row, column: column - 1 }, { row, column: column + 1 },
  ].filter((cell) => cell.row >= 0 && cell.row < size && cell.column >= 0 && cell.column < size);
}

/** Whether there is no wall between two cells that lie next to each other. */
export function isOpen({ rightWalls, bottomWalls }: Pick<Maze, 'rightWalls' | 'bottomWalls'>, from: Cell, to: Cell): boolean {
  const row = Math.min(from.row, to.row);
  const column = Math.min(from.column, to.column);
  return !(from.row === to.row ? rightWalls : bottomWalls)[row]![column];
}

function removeWall({ rightWalls, bottomWalls }: Pick<Maze, 'rightWalls' | 'bottomWalls'>, from: Cell, to: Cell): void {
  const row = Math.min(from.row, to.row);
  const column = Math.min(from.column, to.column);
  (from.row === to.row ? rightWalls : bottomWalls)[row]![column] = false;
}
