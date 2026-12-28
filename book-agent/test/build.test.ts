import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import type { BookSettings } from '../src/book.ts';
import { buildBook } from '../src/build.ts';
import { changeAuthor } from '../src/change-author.ts';
import type { AskClaude } from '../src/claude.ts';
import { drawInterior } from '../src/pdf/interior.ts';
import { wordSearchPages } from '../src/pdf/puzzles/word-search.ts';
import { checkInterior } from '../src/preflight/check.ts';
import { readPdf } from '../src/preflight/read-pdf.ts';
import { createWordSearch } from '../src/puzzles/word-search.ts';
import { createRandom, pick } from '../src/random.ts';
import { BookFolder } from '../src/run/book-folder.ts';
import { writeWords } from '../src/words/write.ts';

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
function fakeClaude({ wordsPerAnswer = 20, flags = [] as { number: number; word: string; reason: string }[] } = {}) {
  const calls: string[] = [];
  const ask: AskClaude = async ({ role, input, schema }) => {
    calls.push(role);
    const numbers = [...input.matchAll(/<puzzle number="(\d+)">/g)].map((match) => Number(match[1]));
    const answers = {
      plan,
      write: { puzzles: numbers.map((number) => ({ number, words: Array.from({ length: wordsPerAnswer }, makeWord) })) },
      review: { flags },
    };
    if (role === 'factCheck') throw new Error('Word searches have no clues to check.');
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

test('asks again only for missing words, and never uses a flagged word', async () => {
  const { ask, calls } = fakeClaude({ wordsPerAnswer: 8 });
  const flaggedWords: string[] = [];
  const askWithFlags: AskClaude = async (request) => {
    if (request.role !== 'review') return ask(request);
    calls.push('review');
    const word = request.input.match(/<words>([^,<]+)/)![1]!;
    flaggedWords.push(word);
    return request.schema.parse({ flags: [{ number: 1, word, reason: 'off_theme' }] });
  };
  const themes = plan.puzzleThemes.slice(0, 1);
  const [puzzle] = await writeWords(settings, themes, [], { write: '', review: '' }, askWithFlags, async () => {});
  assert.equal(puzzle!.words.length, 12);
  assert.ok(flaggedWords.every((word) => !puzzle!.words.includes(word)));
  assert.deepEqual(calls, ['write', 'review', 'write', 'review']);
});

test('stops with a clear message when words run out', async () => {
  const { ask, calls } = fakeClaude({ wordsPerAnswer: 1 });
  await assert.rejects(
    writeWords(settings, plan.puzzleThemes.slice(0, 1), [], { write: '', review: '' }, ask, async () => {}),
    /"Theme 1" has 4 of 12.*Widen the scope/,
  );
  assert.equal(calls.filter((role) => role === 'write').length, 4);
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
