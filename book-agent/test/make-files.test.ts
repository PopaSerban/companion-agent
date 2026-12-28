import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeInterior, PuzzleError, titleTextSchema, type PrintSettings } from '../src/index.ts';

const settings: PrintSettings = {
  kind: 'word-search', author: 'Sample Author', puzzles: 24, wordsPerPuzzle: 6, gridSize: 12, difficulty: 'easy', trim: '6x9', paper: 'white', seed: 1,
};
const text = { title: 'My Birds', subtitle: 'Words I typed myself' };
const words = ['Robin', 'Finch', 'Heron', 'Swift', 'Eagle', 'Raven'];
const lists = Array.from({ length: 24 }, (_, index) => ({ title: `Birds ${index + 1}`, words }));

test('makes a checked interior from typed words, with a shorter last list', async () => {
  const { pageCount, checks } = await makeInterior(settings, text, lists.with(-1, { title: 'Last birds', words: words.slice(0, 2) }));
  assert.equal(pageCount, 32);
  assert.deepEqual(checks.filter(({ passed }) => !passed), []);
});

test('names the puzzle that cannot be made', async () => {
  const broken = lists.with(3, { title: 'Too long', words: ['Extraordinarily'] });
  await assert.rejects(makeInterior(settings, text, broken), (error) => error instanceof PuzzleError && error.puzzleIndex === 3);
});

test('needs no subtitle, and reports each finished puzzle', async () => {
  const { wordsPerPuzzle, gridSize, ...common } = settings;
  const progress: number[][] = [];
  const onProgress = (...step: number[]) => progress.push(step);
  const { checks } = await makeInterior({ ...common, kind: 'maze' }, titleTextSchema.parse({ title: 'My Mazes' }), [], { onProgress });
  assert.ok(checks.every(({ passed }) => passed));
  assert.deepEqual([progress.length, progress[0], progress.at(-1)], [24, [1, 24], [24, 24]]);
});
