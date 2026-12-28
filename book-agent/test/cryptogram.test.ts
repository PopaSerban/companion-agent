import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { buildBook } from '../src/build.ts';
import type { AskClaude } from '../src/claude.ts';
import {
  createCryptogram, findCryptogramProblems, findSizeProblem, isLargePrint, makeInterior, PuzzleError, selectTexts, type PrintSettings,
} from '../src/index.ts';
import { createRandom, pick } from '../src/random.ts';
import { BookFolder } from '../src/run/book-folder.ts';

const settings = {
  kind: 'cryptogram', author: 'Ann Lee', puzzles: 32, difficulty: 'easy', trim: '8.5x11', paper: 'white', seed: 1,
} as const;
const text = "The kettle knows the best stories, but it only whistles when somebody finally sits down and isn't in a hurry.";
const random = createRandom(5);
const makeText = () => Array.from({ length: 24 }, () => pick(['garden', 'the', 'window', 'quietly', 'a', 'morning', 'jam', 'spoon', 'waits'], random)).join(' ');

test('every code can be read back, and no letter stands for itself', () => {
  for (let seed = 0; seed < 200; seed++) {
    const cryptogram = createCryptogram({ text, given: 4, seed });
    assert.deepEqual(findCryptogramProblems(cryptogram), []);
    assert.equal(cryptogram.given.length, 4);
    assert.equal(cryptogram.coded.replace(/[A-Z]/g, ''), cryptogram.text.replace(/[A-Z]/g, ''));
  }
  assert.deepEqual(createCryptogram({ text, given: 2, seed: 9 }), createCryptogram({ text, given: 2, seed: 9 }));
});

test('the check finds a letter with two codes, a code with two meanings and an unchanged letter', () => {
  const problems = (coded: string) => findCryptogramProblems({ text: 'NOON', coded, given: [] });
  assert.deepEqual(problems('XYYZ'), ['N has two codes']);
  assert.deepEqual(problems('XXXX'), ['X stands for two letters']);
  assert.deepEqual(problems('XOOX'), ['O stands for itself']);
});

test('turns down quotes, digits, short texts and repeats', () => {
  const reasons = selectTexts(
    [text, `As she said, “${text}”`, text.replace('best', '12'), 'Too short.', `Remember that ${text.slice(4)}`].map((it) => ({ title: 'Tea', text: it })), [],
  ).rejected.map(({ reason }) => reason);
  assert.deepEqual(reasons.map((reason) => reason.split(',')[0]), [
    'has quotation marks', 'has digits', 'is too short', 'repeats another text in this book',
  ]);
});

test('pages pass every check at each size, and tight pages are refused', async () => {
  const texts = Array.from({ length: 64 }, (_, index) => ({ title: `Tea ${index}`, text: index % 2 ? text : makeText().slice(0, 180) }));
  for (const trim of ['6x9', '8.5x11'] as const) {
    const { checks } = await makeInterior({ ...settings, trim, puzzles: 64 }, { title: 'My Codes' }, texts);
    assert.deepEqual(checks.filter(({ passed }) => !passed), [], trim);
  }
  const { checks } = await makeInterior({ ...settings, puzzles: 64, puzzlesPerPage: 2 }, { title: 'My Codes' }, texts);
  assert.deepEqual(checks.filter(({ passed }) => !passed), []);
  assert.equal(isLargePrint(settings), true);
  const problem = (change: object) => findSizeProblem({ ...settings, ...change } as PrintSettings);
  assert.match(problem({ trim: '6x9', puzzlesPerPage: 2 })!, /too little room/);
  assert.match(problem({ trim: '6x9', largePrint: true })!, /16 pt/);
  await assert.rejects(makeInterior({ ...settings, puzzles: 1 }, { title: 'My Codes' }, [{ title: 'Tea', text: 'Hi' }]), PuzzleError);
});

test('a book never prints a flagged text, and a second build asks nothing', async () => {
  const root = await mkdtemp(join(tmpdir(), 'codes-'));
  const folder = new BookFolder(root, 'codes');
  await folder.create({ ...settings, slug: 'codes', theme: 'quiet kitchens', audience: 'adults' });
  const flagged: string[] = [];
  let calls = 0;
  const ask: AskClaude = async ({ role, input, schema }) => {
    calls++;
    if (role === 'plan') {
      return schema.parse({ title: 'Kitchen Cryptograms', subtitle: 'Thirty-two short texts', backCoverText: 'Thirty-two cryptograms about kitchens. All solutions are included.' });
    }
    if (role === 'factCheck') {
      flagged.push(input.match(/<entry>1\. Tea: ([^<]+)/)![1]!);
      return schema.parse({ flags: [{ number: 1, reason: 'known' }] });
    }
    return schema.parse({ texts: Array.from({ length: 15 }, () => ({ title: 'Tea', text: makeText() })) });
  };
  assert.deepEqual((await buildBook(folder, ask, () => {})).failedChecks, []);
  const printed = (await folder.readTexts()).map((entry) => entry.text);
  assert.equal(printed.length, 32);
  assert.ok(flagged.length > 0 && flagged.every((it) => !printed.includes(it)));
  const before = calls;
  await buildBook(folder, ask, () => {});
  assert.equal(calls, before);
  await rm(root, { recursive: true });
});
