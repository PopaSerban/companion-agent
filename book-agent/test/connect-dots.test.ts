import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DIFFICULTIES, findSizeProblem, isLargePrint, makeCover, makeInterior, makePreview, type PrintSettings } from '../src/index.ts';
import { createDocument } from '../src/pdf/canvas.ts';
import { createConnectDots, findConnectDotsProblems, NUMBER_WIDTH, usablePictures } from '../src/puzzles/connect-dots.ts';
import { DOT_LEVELS, DOT_PICTURES } from '../src/puzzles/dot-levels.ts';

const settings = {
  kind: 'connect-dots', author: 'Ann Lee', puzzles: 40, difficulty: 'easy', trim: '8.5x11', paper: 'white', seed: 1,
} as const;
const text = { title: 'My Animals' };

test('every animal passes the check, also when it is mirrored and starts at another dot', () => {
  for (const difficulty of DIFFICULTIES) {
    const count = DOT_PICTURES[difficulty];
    assert.equal(usablePictures(difficulty).length, count, difficulty);
    const puzzles = createConnectDots({ difficulty, count, seed: 7 });
    assert.equal(new Set(puzzles.map(({ name }) => name)).size, count);
    for (const puzzle of puzzles) {
      assert.deepEqual(findConnectDotsProblems(puzzle), [], puzzle.name);
      assert.ok(puzzle.dots.length <= DOT_LEVELS[difficulty].maxDots);
    }
    assert.deepEqual(createConnectDots({ difficulty, count, seed: 7 }), puzzles);
  }
});

test('the check finds dots in the wrong order, numbers in the way and a lost shape', () => {
  const [puzzle] = usablePictures('easy');
  const { dots } = puzzle!;
  const problems = (changed: typeof dots) => findConnectDotsProblems({ ...puzzle!, dots: changed }).join();
  assert.match(problems([dots[20]!, ...dots.slice(1, 20), dots[0]!, ...dots.slice(21)]), /its lines cross/);
  assert.match(problems(dots.map((dot, index) => (index === 1 ? { ...dot, label: dots[0]!.label } : dot))), /numbers 1 and 2 overlap/);
  assert.match(problems(dots.map((dot, index) => (index === 1 ? { ...dot, label: dots[9]!.label } : dot))), /number 2 seems to belong to dot 10/);
  const square = [[0, 0], [1000, 0], [1000, 1000], [0, 1000]].map(([x, y]) => ({ x: x!, y: y! }));
  assert.ok(findConnectDotsProblems(puzzle!, square).includes('it does not look like the animal'));
});

test('two printed digits are no wider than the room the check gives them', async () => {
  const { fonts } = await createDocument();
  for (const font of [fonts.regular, fonts.bold]) {
    for (let number = 10; number < 100; number++) assert.ok(font.widthOfTextAtSize(String(number), 1) <= NUMBER_WIDTH, `${number}`);
  }
});

test('pages and cover pass every check, and small or repeated pictures are refused', async () => {
  for (const change of [{}, { trim: '6x9', difficulty: 'medium' }] as const) {
    const changed = { ...settings, ...change };
    const { checks, pageCount } = await makeInterior(changed, text);
    const cover = await makeCover(changed, text, pageCount);
    assert.deepEqual([...checks, ...cover.checks].filter(({ passed }) => !passed), []);
  }
  assert.ok((await makePreview(settings, text)).length > 0);
  assert.deepEqual([isLargePrint(settings), isLargePrint({ ...settings, difficulty: 'medium' }), isLargePrint({ ...settings, difficulty: 'hard' })], [true, true, false]);
  const problem = (change: object) => findSizeProblem({ ...settings, ...change } as PrintSettings);
  assert.match(problem({ trim: '6x9', difficulty: 'hard' })!, /hard to read/);
  assert.match(problem({ puzzles: 90 })!, /69 animals/);
  assert.match(problem({ difficulty: 'hard', largePrint: true })!, /16 pt/);
});
