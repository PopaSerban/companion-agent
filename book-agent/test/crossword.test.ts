import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createCrossword, findCrosswordProblems, makeInterior, PuzzleError, selectClues } from '../src/index.ts';

const answers = [
  'Trowel', 'Rose', 'Tulip', 'Seed', 'Rake', 'Compost', 'Fern', 'Hedge', 'Soil', 'Petal', 'Watering can', 'Lawn', 'Ivy', 'Daisy',
  'Gloves', 'Orchid', 'Shed', 'Root', 'Mulch', 'Stem', 'Bulb', 'Terrace', 'Nettle', 'Ladder', 'Apple tree',
];
const entries = answers.map((answer) => ({ answer, clue: 'Something that is found in many gardens' }));

test('every seed gives one connected crossword in which each word has a clue', () => {
  for (let seed = 0; seed < 25; seed++) {
    const crossword = createCrossword({ entries, count: 16, maxSize: 15, seed });
    assert.deepEqual(findCrosswordProblems(crossword), []);
    assert.equal(crossword.across.length + crossword.down.length, 16);
    assert.ok(crossword.rows.length <= 15 && crossword.rows[0]!.length <= 15);
  }
  assert.deepEqual(createCrossword({ entries, count: 16, maxSize: 15, seed: 3 }), createCrossword({ entries, count: 16, maxSize: 15, seed: 3 }));
});

test('joins a list that has no spare words', () => {
  for (let seed = 0; seed < 20; seed++) {
    const typed = entries.slice(seed % 10, (seed % 10) + 12);
    const { across, down } = createCrossword({ entries: typed, count: 12, maxSize: 15, seed });
    assert.equal(across.length + down.length, 12);
  }
});

test('the check finds a loose word, a missing clue and a wrong letter', () => {
  const place = (answer: string, row: number, column: number) => ({ answer, clue: 'Clue', number: 1, start: { row, column } });
  const rows = [['C', 'A', 'T'], [null, null, null], ['D', 'O', 'G']];
  const loose = { rows, across: [place('Cat', 0, 0), place('Dog', 2, 0)], down: [] };
  assert.deepEqual(findCrosswordProblems(loose), ['some words do not connect with the others']);
  assert.deepEqual(findCrosswordProblems({ ...loose, across: [place('Cat', 0, 0), place('Dot', 2, 0)] }).slice(0, 2), [
    'DOG at 2,0 has no clue across', 'DOT at 2,0 is not in the grid across',
  ]);
});

test('says so when words cannot be joined', () => {
  const loners = [{ answer: 'Bob', clue: 'Name' }, { answer: 'Kick', clue: 'Hit with a foot' }];
  assert.throws(() => createCrossword({ entries: loners, count: 2, maxSize: 15, seed: 1 }), /Only 1 of 2 words/);
});

test('rejects clues that give the answer away or cannot be printed', () => {
  const { accepted, rejected } = selectClues(
    [
      { answer: 'Seed', clue: 'Seeds grow from it' }, { answer: 'Car', clue: 'It is no scarf' }, { answer: 'Rake', clue: ' ' },
      { answer: 'Apple tree', clue: 'It gives an apple' }, { answer: 'Rose', clue: 'A flower 🌹' },
    ],
    { minLetters: 3, maxLetters: 12 }, { inPuzzle: [], inBook: new Set() },
  );
  assert.deepEqual(accepted.map(({ answer }) => answer), ['Car']);
  assert.equal(rejected.length, 4);
});

test('crossword pages pass every check, on the smallest and the largest page', async () => {
  const clues = entries.map(({ answer }, index) => ({ answer, clue: index % 3 ? 'It grows here' : 'Something that people who love gardens use nearly every day of the summer' }));
  const lists = Array.from({ length: 24 }, (_, index) => ({ title: `Garden ${index + 1}`, clues }));
  const settings = {
    kind: 'crossword', author: 'Sample Author', puzzles: 24, wordsPerPuzzle: 16, gridSize: 15, difficulty: 'medium', paper: 'white', seed: 1,
  } as const;
  for (const trim of ['6x9', '8.5x11'] as const) {
    const { checks } = await makeInterior({ ...settings, trim }, { title: 'Garden Crosswords' }, lists);
    assert.deepEqual(checks.filter(({ passed }) => !passed), []);
  }
  const broken = lists.with(2, { title: 'Empty', clues: [] });
  await assert.rejects(
    makeInterior({ ...settings, trim: '6x9' }, { title: 'Garden Crosswords' }, broken),
    (error) => error instanceof PuzzleError && error.puzzleIndex === 2,
  );
});
