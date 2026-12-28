import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMaze, isOpen, MAZE_SIZES, neighbors } from '../src/puzzles/maze.ts';
import type { Cell } from '../src/puzzles/word-search.ts';

const key = ({ row, column }: Cell) => `${row},${column}`;

test('every maze has exactly one way through, and it is the printed one', () => {
  for (const size of Object.values(MAZE_SIZES)) {
    for (let seed = 1; seed <= 5; seed++) {
      const maze = createMaze({ size, seed });
      const cells = Array.from({ length: size * size }, (_, i) => ({ row: Math.floor(i / size), column: i % size }));

      // All cells connected by one opening less than there are cells: no loops, so one way between any two.
      const reached = new Set([key(cells[0]!)]);
      const queue = [cells[0]!];
      let openings = 0;
      for (let cell = queue.pop(); cell; cell = queue.pop()) {
        for (const next of neighbors(cell, size).filter((other) => isOpen(maze, cell!, other))) {
          openings++;
          if (reached.has(key(next))) continue;
          reached.add(key(next));
          queue.push(next);
        }
      }
      assert.equal(reached.size, size * size);
      assert.equal(openings / 2, size * size - 1);

      assert.deepEqual([maze.path[0], maze.path.at(-1)], [cells[0], cells.at(-1)]);
      assert.equal(new Set(maze.path.map(key)).size, maze.path.length);
      maze.path.slice(1).forEach((cell, index) => {
        const previous = maze.path[index]!;
        assert.equal(Math.abs(cell.row - previous.row) + Math.abs(cell.column - previous.column), 1);
        assert.ok(isOpen(maze, previous, cell));
      });
    }
  }
});
