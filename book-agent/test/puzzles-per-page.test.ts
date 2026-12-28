import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findSizeProblem, isLargePrint, makeInterior, type PrintSettings } from '../src/index.ts';
import { readPdf } from '../src/preflight/read-pdf.ts';

const sudoku = {
  kind: 'sudoku', author: 'Ann Lee', puzzles: 82, difficulty: 'easy', trim: '8.5x11', paper: 'white', seed: 1,
} as const;
const text = { title: 'My Puzzles' };

test('prints two or four puzzles on a page, each with its number, and passes every KDP check', async () => {
  for (const kind of ['sudoku', 'maze'] as const) {
    for (const [puzzlesPerPage, pages] of [[2, 64], [4, 44]] as const) {
      const { pdf, pageCount, checks } = await makeInterior({ ...sudoku, kind, trim: '6x9', puzzlesPerPage }, text);
      assert.equal(pageCount, pages);
      assert.deepEqual(checks.filter(({ passed }) => !passed), []);
      const printed = (await readPdf(pdf)).pages.flatMap(({ texts }) => texts.map(({ text }) => text)).join(' ');
      const heading = kind === 'sudoku' ? 'Sudoku' : 'Maze';
      // Once above the puzzle and once above its solution. The last page of puzzles is not full.
      assert.equal(printed.match(new RegExp(`${heading} 82\\b`, 'g'))?.length, 2);
    }
  }
});

test('refuses puzzles that are too small to read or to draw in', () => {
  const problem = (change: object) => findSizeProblem({ ...sudoku, ...change } as PrintSettings);
  assert.equal(isLargePrint({ ...sudoku, puzzlesPerPage: 4 }), true);
  assert.equal(problem({ puzzlesPerPage: 4, largePrint: true }), undefined);
  assert.match(problem({ puzzlesPerPage: 4, trim: '6x9', largePrint: true })!, /Large print needs digits of 16 pt/);
  assert.match(problem({ kind: 'maze', difficulty: 'hard', puzzlesPerPage: 4 })!, /too narrow for a pencil/);
  assert.match(
    problem({ kind: 'word-search', wordsPerPuzzle: 24, gridSize: 15, trim: '6x9', largePrint: true })!, /smaller grid, fewer words/,
  );
  const heart = { kind: 'word-search', shape: 'heart', gridSize: 20 };
  assert.equal(problem({ ...heart, wordsPerPuzzle: 18 }), undefined);
  assert.match(problem({ ...heart, wordsPerPuzzle: 19 })!, /room for 18 words/);
  assert.match(problem({ ...heart, wordsPerPuzzle: 12, trim: '6x9' })!, /solutions would be too small/);
});
