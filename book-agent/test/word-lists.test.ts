import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createHangman, createMissingVowels, createNumberSearch, createWordScramble, DIFFICULTIES, findGridProblems, findHangmanProblems, findMissingVowelProblems, findScrambleProblems, findSizeProblem, isLargePrint, makeCover, makeInterior,
  selectNumbers, selectWords, wordRules, type PrintSettings,
} from '../src/index.ts';
import { toDigits } from '../src/words/letters.ts';
import { makeNumbers } from '../src/words/numbers.ts';

const common = { author: 'Ann Lee', puzzles: 24, difficulty: 'easy', trim: '8.5x11', paper: 'white', seed: 1 } as const;
const words = ['Ice cream', "Shepherd's pie", 'Crème brûlée', 'Teaspoon', 'Whisk', 'Sourdough', 'Toaster', 'Pancake'];
const lists = Array.from({ length: 24 }, () => ({ title: 'In the Kitchen', words }));
const failed = (checks: { passed: boolean }[]) => checks.filter(({ passed }) => !passed);

test('made-up numbers are each in the grid exactly once', () => {
  for (const difficulty of DIFFICULTIES) {
    for (let seed = 0; seed < 30; seed++) {
      const numbers = makeNumbers({ gridSize: 15, wordsPerPuzzle: 18 }, seed);
      const puzzle = createNumberSearch({ words: numbers, size: 15, difficulty, seed });
      assert.equal(numbers.length, 18);
      assert.deepEqual(findGridProblems(puzzle, toDigits), []);
    }
  }
});

test('the grid check finds a second copy and a wrong solution', () => {
  const rows = ['1234', '0000', '4321', '0000'];
  const place = (start: number, end: number) => [{ word: '12-34', start: { row: 0, column: start }, end: { row: 0, column: end } }];
  assert.deepEqual(findGridProblems({ rows, placements: place(0, 3) }, toDigits), ['"12-34" is in the grid 2 times']);
  assert.deepEqual(findGridProblems({ rows: ['1234', '0000', '0000', '0000'], placements: place(1, 3) }, toDigits), ['the solution of "12-34" is in the wrong place']);
});

test('turns down numbers that cannot share a grid', () => {
  const { accepted, rejected } = selectNumbers(['555-0142', '12', '2410555', 'twelve', '14881', '31415926'], { minDigits: 4, maxDigits: 12 });
  assert.deepEqual(accepted, ['555-0142', '31415926']);
  assert.deepEqual(rejected.map(({ reason }) => reason.split(',')[0]), ['too short', 'overlaps with "555-0142"', 'is not a number', 'blocked number']);
});

test('scrambles keep their letters, and the check finds the ones that do not', () => {
  for (const difficulty of DIFFICULTIES) {
    for (let seed = 0; seed < 100; seed++) assert.deepEqual(findScrambleProblems(createWordScramble({ words, difficulty, seed })), []);
  }
  const [phrase] = createWordScramble({ words: ['Ice cream'], difficulty: 'easy', seed: 1 });
  assert.match(phrase!.printed, /^[CEI]{3} [ACEMR]{5}$/);
  assert.equal(phrase!.given, 'I');
  const task = (answer: string, printed: string) => ({ answer, printed, given: '' });
  assert.match(findScrambleProblems([task('LISTEN', 'LISTEN')]).join(), /is not mixed/);
  assert.match(findScrambleProblems([task('LISTEN', 'NETSIX')]).join(), /does not have the letters/);
  assert.match(findScrambleProblems([task('LISTEN', 'NETSIL'), task('SILENT', 'TNELIS')]).join(), /have the same letters/);
  const { rejected } = selectWords(['Listen', 'Silent'], wordRules({ kind: 'word-scramble' }), { inPuzzle: [], inBook: new Set() });
  assert.equal(rejected[0]!.reason, 'has the same letters as "Listen"');
});

test('missing vowels can be put back, and the check finds the ones that cannot', () => {
  const [easy] = createMissingVowels({ words: ['Crème brûlée'], difficulty: 'easy' });
  const [medium] = createMissingVowels({ words: ['Crème brûlée'], difficulty: 'medium' });
  assert.equal(easy!.printed, 'CR_M_ BR_L__');
  assert.deepEqual([medium!.printed, medium!.hint], ['CRM BRL', '+5']);
  const task = (answer: string, printed: string, hint?: string) => ({ answer, printed, given: '', ...(hint && { hint }) });
  assert.match(findMissingVowelProblems([task('SPOON', 'SP_N')]).join(), /wrong number of gaps/);
  assert.match(findMissingVowelProblems([task('SPOON', 'SPT')]).join(), /does not fit/);
  assert.match(findMissingVowelProblems([task('SPOON', 'SPN', '+3')]).join(), /has 2 vowels/);
  assert.match(findMissingVowelProblems([task('SPOON', 'SPN'), task('SPIN', 'SPN')]).join(), /look the same/);
  const { rejected } = selectWords(['Spoon', 'Spin', 'Rhythm', 'Oboe', 'Eau de vie'], wordRules({ kind: 'missing-vowels' }), { inPuzzle: [], inBook: new Set() });
  assert.deepEqual(rejected.map(({ reason }) => reason), [
    'looks like "Spoon" without vowels', 'has no vowels', 'has too few consonants', 'has a word with only vowels',
  ]);
});

test('hangman shows a letter everywhere or nowhere, and never gives the word away', () => {
  const printed = DIFFICULTIES.map((difficulty) => createHangman({ words: ['Tea kettle'], difficulty })[0]!.printed);
  assert.deepEqual(printed, ['TE_ _ETT_E', 'T__ __TT__', '___ ______']);
  const task = (answer: string, shown: string) => ({ answer, printed: shown, given: '' });
  assert.match(findHangmanProblems([task('BUTTER', '__T___')]).join(), /hides it in another/);
  assert.match(findHangmanProblems([task('BUTTER', 'BUTT_R')]).join(), /gives the answer away/);
  const { rejected } = selectWords(['Teat', 'Butter'], wordRules({ kind: 'hangman' }), { inPuzzle: [], inBook: new Set() });
  assert.deepEqual(rejected.map(({ word }) => word), ['Teat']);
});

test('pages and covers pass every check, and lists that would be too small are refused', async () => {
  const grid = { ...common, kind: 'number-search', wordsPerPuzzle: 18, gridSize: 15 } as const;
  const hangman = { ...common, kind: 'hangman', wordsPerPuzzle: 4 } as const;
  const vowels = { ...common, kind: 'missing-vowels', wordsPerPuzzle: 12 } as const;
  const scramble = { ...common, kind: 'word-scramble', wordsPerPuzzle: 12 } as const;
  for (const [settings, content] of [
    [grid, []], [{ ...grid, shape: 'heart', gridSize: 20, wordsPerPuzzle: 12 }, []], [scramble, lists], [{ ...scramble, trim: '6x9' }, lists],
    [vowels, lists], [{ ...vowels, difficulty: 'medium', trim: '6x9' }, lists],
    [hangman, lists.map((list) => ({ ...list, words: words.slice(0, 4) }))], [{ ...hangman, wordsPerPuzzle: 1, trim: '6x9' }, lists.map((list) => ({ ...list, words: ['Pancake'] }))],
    [{ ...scramble, wordsPerPuzzle: 24 }, lists.map((list) => ({ ...list, words: [...words, ...words.map((word) => `Big ${word}`.slice(0, 16)), ...words.map((word) => `${word.slice(0, 5)}zq`)] }))],
  ] as const) {
    const { checks, pageCount } = await makeInterior(settings, { title: 'My Puzzles' }, content);
    const cover = await makeCover(settings, { title: 'My Puzzles' }, pageCount);
    assert.deepEqual(failed([...checks, ...cover.checks]), [], settings.kind);
  }
  assert.deepEqual([isLargePrint(scramble), isLargePrint({ ...scramble, wordsPerPuzzle: 24 })], [true, false]);
  const problem = (change: object) => findSizeProblem({ ...scramble, ...change } as PrintSettings);
  assert.match(problem({ wordsPerPuzzle: 24, trim: '6x9' })!, /too small/);
  assert.match(problem({ wordsPerPuzzle: 24, largePrint: true })!, /16 pt/);
});
