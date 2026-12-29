import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { BookSettings } from '../src/book.ts';
import { buildBook } from '../src/build.ts';
import { changeAuthor } from '../src/change-author.ts';
import { SpendingLimitError, type AskClaude } from '../src/claude.ts';
import { drawInterior } from '../src/pdf/interior.ts';
import { wordSearchPages } from '../src/pdf/puzzles/word-search.ts';
import { checkInterior } from '../src/preflight/check.ts';
import { readPdf } from '../src/preflight/read-pdf.ts';
import { createWordSearch } from '../src/puzzles/word-search.ts';
import { createRandom, pick } from '../src/random.ts';
import { BookFolder } from '../src/run/book-folder.ts';
import { editWords, writeWords, type WordContext, type WordStore } from '../src/words/write.ts';

const settings: Extract<BookSettings, { kind: 'word-search' }> = {
  kind: 'word-search', slug: 'test-book', theme: 'garden birds', audience: 'adults', author: 'Ann Lee', puzzles: 70,
  wordsPerPuzzle: 12, gridSize: 15, difficulty: 'medium', trim: '8.5x11', paper: 'cream', seed: 1,
};
const plan = {
  title: 'Garden Birds Word Search',
  subtitle: 'Seventy large-print puzzles for quiet mornings',
  backCoverText: 'Seventy word searches about the birds that visit gardens. All solutions are included.',
  puzzleThemes: Array.from({ length: 70 }, (_, index) => ({ title: `Theme ${index + 1}`, scope: 'Anything goes here.' })),
};
const random = createRandom(1);
const makeWord = () => Array.from({ length: 8 }, (_, i) => pick([...(i % 2 ? 'AEIOU' : 'BDGLMNPRTV')], random)).join('');

/** Answers like Claude would, from the puzzle numbers in the prompt. */
function fakeClaude({ wordsPerAnswer = 20 } = {}) {
  const calls: string[] = [];
  const ask: AskClaude = async ({ role, input, schema }) => {
    calls.push(role);
    const numbers = [...input.matchAll(/<puzzle number="(\d+)">/g)].map((match) => Number(match[1]));
    const answers = {
      plan,
      write: { puzzles: numbers.map((number) => ({ number, words: Array.from({ length: wordsPerAnswer }, makeWord) })) },
      themeCheck: { flags: [] },
      safetyCheck: { flags: [] },
      edit: { weakWords: [], repeatedThemes: [] },
    };
    if (role === 'factCheck' || role === 'review') throw new Error(`Word searches do not need "${role}".`);
    return schema.parse(answers[role]);
  };
  return { ask, calls };
}

const root = await mkdtemp(join(tmpdir(), 'books-'));
after(() => rm(root, { recursive: true }));

test('builds a book that passes every KDP check, and a second build asks Claude nothing', async () => {
  const folder = new BookFolder(root, settings.slug);
  await folder.create(settings);
  const first = fakeClaude();
  assert.deepEqual(await buildBook(folder, first.ask, () => {}), { pageCount: 90, failedChecks: [] });
  assert.equal(first.calls.filter((role) => role === 'plan').length, 1);

  const renamed = await changeAuthor(folder, 'Maria Popescu', fakeClaude().ask, () => {});
  assert.deepEqual(renamed?.failedChecks, []);
  const [titlePage] = (await readPdf(new Uint8Array((await folder.readFinished()).interior))).pages;
  assert.match(titlePage!.texts.map(({ text }) => text).join(' '), /Maria Popescu/);

  const second = fakeClaude();
  assert.deepEqual((await buildBook(folder, second.ask, () => {})).failedChecks, []);
  assert.deepEqual(second.calls, []);
});

test('preflight catches a file made for another trim size', async () => {
  const words = Array.from({ length: 12 }, makeWord);
  const puzzle = createWordSearch({ words, size: 15, difficulty: 'easy', seed: 1 });
  const bytes = await drawInterior({ ...settings, puzzles: 1 }, plan, wordSearchPages(settings, [{ title: 'One', puzzle }]));
  const failed = checkInterior(await readPdf(bytes), { ...settings, trim: '6x9' }, plan).filter(({ passed }) => !passed);
  assert.deepEqual(failed.map(({ name }) => name), ['Page count', 'Page size', 'Margins']);
  assert.deepEqual(failed.at(-1)?.pages, [1, 2, 3, 4]);
});

const noPrompts = { write: '', widen: '', edit: '', review: { theme: '', safety: '' } };
const contextOf = (ask: AskClaude): WordContext => ({ settings, prompts: noPrompts, ask });
const noStore: WordStore = { saveWords: async () => {}, saveThemes: async () => {} };

test('asks again only for missing words, says why words were rejected and never uses them', async () => {
  const { ask, calls } = fakeClaude({ wordsPerAnswer: 8 });
  const flagged: string[] = [];
  const requests: string[] = [];
  const askWithFlags: AskClaude = async (request) => {
    if (request.role === 'write') requests.push(request.input);
    if (request.role !== 'themeCheck') return ask(request);
    const word = request.input.match(/<words>([^,<]+)/)![1]!;
    flagged.push(word);
    return request.schema.parse({ flags: [{ number: 1, word, reason: 'off_theme' }] });
  };
  const [puzzle] = await writeWords(contextOf(askWithFlags), plan.puzzleThemes.slice(0, 1), [], noStore);
  assert.equal(puzzle!.words.length, 12);
  assert.ok(flagged.every((word) => !puzzle!.words.includes(word)));
  assert.match(requests[1]!, new RegExp(`<rejected>${flagged[0]} \\(does not belong`));
  assert.deepEqual(calls, ['write', 'safetyCheck', 'write', 'safetyCheck']);
});

test('widens a theme that runs dry, and stops with a clear message when that does not help', async () => {
  const { ask, calls } = fakeClaude({ wordsPerAnswer: 1 });
  let isWider = false;
  const askWider = (wordsWhenWider: number): AskClaude => async (request) => {
    if (request.role === 'plan') {
      calls.push('plan');
      isWider = true;
      return request.schema.parse({ themes: [{ number: 1, title: 'Wider theme', scope: 'Much more goes here.' }] });
    }
    return isWider && request.role === 'write' ? fakeClaude({ wordsPerAnswer: wordsWhenWider }).ask(request) : ask(request);
  };
  const themes = plan.puzzleThemes.slice(0, 1);
  let saved = themes;
  const [puzzle] = await writeWords(contextOf(askWider(20)), themes, [], { ...noStore, saveThemes: async (done) => { saved = done; } });
  assert.deepEqual([puzzle!.title, puzzle!.words.length, saved[0]!.title], ['Wider theme', 12, 'Wider theme']);

  isWider = false;
  await assert.rejects(writeWords(contextOf(askWider(1)), themes, [], noStore), /"Wider theme" has 4 of 12.*Widen the scope/);
  assert.equal(calls.filter((role) => role === 'plan').length, 2);
});

test('the final editor replaces weak words and repeated themes, and leaves the rest alone', async () => {
  const { ask } = fakeClaude();
  const themes = plan.puzzleThemes.slice(0, 3);
  const before = await writeWords(contextOf(ask), themes, [], noStore);
  const weak = before[0]!.words[3]!;
  const askEditor: AskClaude = async (request) => request.role !== 'edit' ? ask(request) : request.schema.parse({
    weakWords: [{ number: 1, words: [weak], reason: 'filler' }, { number: 9, words: ['Ghost'], reason: 'no such puzzle' }],
    repeatedThemes: [{ number: 3, newTheme: { title: 'Fresh theme', scope: 'Something else.' }, reason: 'like puzzle 2' }],
  });
  const { puzzles, edits } = await editWords(contextOf(askEditor), themes, before, noStore);
  assert.deepEqual(edits.map(({ index }) => index), [0, 2]);
  assert.deepEqual(puzzles[0]!.words.slice(0, 11), before[0]!.words.filter((word) => word !== weak));
  assert.ok(puzzles.every(({ words }) => words.length === 12) && !puzzles[0]!.words.includes(weak));
  assert.equal(puzzles[1], before[1]);
  assert.equal(puzzles[2]!.title, 'Fresh theme');
});

test('a spending limit keeps the finished puzzles, and only skips the final reading when all are done', async () => {
  const small = { ...settings, level: 'smart' as const, puzzles: 20 };
  const planned = { ...plan, puzzleThemes: plan.puzzleThemes.slice(0, 20) };
  const stopAt = (role: string, count: number): AskClaude => {
    const { ask } = fakeClaude();
    let seen = 0;
    return async (request) => {
      if (request.role === role && ++seen === count) throw new SpendingLimitError('limit');
      return ask(request);
    };
  };
  const folder = new BookFolder(root, 'limited');
  await folder.create({ ...small, slug: 'limited' });
  await folder.savePlan({ ...planned, drawings: [] });
  await assert.rejects(buildBook(folder, stopAt('write', 3), () => {}), SpendingLimitError);
  assert.equal((await folder.readWords()).length, 10);

  assert.deepEqual((await buildBook(folder, stopAt('edit', 1), () => {})).failedChecks, []);
  assert.equal(await folder.readEdits(), undefined);
  await buildBook(folder, fakeClaude().ask, () => {});
  assert.deepEqual(await folder.readEdits(), []);
});

test('builds sudoku and maze books, and asks Claude only for the cover text', async () => {
  for (const kind of ['sudoku', 'maze'] as const) {
    const { wordsPerPuzzle, gridSize, ...common } = settings;
    const folder = new BookFolder(root, kind);
    await folder.create({ ...common, kind, slug: kind, trim: '6x9' });
    const roles: string[] = [];
    const ask: AskClaude = async ({ role, schema }) => {
      roles.push(role);
      const { puzzleThemes, ...cover } = plan;
      return schema.parse(cover);
    };
    assert.deepEqual(await buildBook(folder, ask, () => {}), { pageCount: 90, failedChecks: [] });
    assert.deepEqual(roles, ['plan']);
  }
});

test('builds a crossword book, leaves out flagged clues and never writes finished puzzles again', async () => {
  const folder = new BookFolder(root, 'crossword');
  await folder.create({ ...settings, kind: 'crossword', slug: 'crossword', puzzles: 20 });
  const flagged: string[] = [];
  const roles: string[] = [];
  const ask: AskClaude = async ({ role, input, schema }) => {
    roles.push(role);
    const numbers = [...input.matchAll(/<puzzle number="(\d+)">/g)].map((match) => Number(match[1]));
    if (role === 'plan') return schema.parse({ ...plan, puzzleThemes: plan.puzzleThemes.slice(0, 20) });
    if (role === 'factCheck') {
      const answer = input.match(/<entry>([^:]+)/)![1]!;
      flagged.push(answer);
      return schema.parse({ flags: [{ number: 1, answer, reason: 'wrong' }] });
    }
    const entries = () => Array.from({ length: 20 }, () => ({ answer: makeWord().slice(0, 6), clue: 'It has six letters' }));
    return schema.parse({ puzzles: numbers.map((number) => ({ number, entries: entries() })) });
  };
  assert.deepEqual(await buildBook(folder, ask, () => {}), { pageCount: 28, failedChecks: [] });
  const answers = (await folder.readClues()).flatMap(({ clues }) => clues.map(({ answer }) => answer));
  assert.ok(flagged.length > 0 && flagged.every((answer) => !answers.includes(answer)));

  roles.length = 0;
  await buildBook(folder, ask, () => {});
  assert.deepEqual(roles, []);
});
