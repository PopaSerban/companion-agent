import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLogger } from '../src/http/logging.ts';
import { englishWords } from '../src/words/dictionary.ts';
import { WordListOrder, collectWords, wordListHandler, type WordListResult } from '../src/words/wordList.ts';
import { FakeText, noReport } from './support.ts';

const { signal } = new AbortController();
const forest = WordListOrder.parse({ description: 'forest', puzzles: 1, wordsPerPuzzle: 4 });
const job = { id: 'job', owner_id: 'ana', kind: 'word_list', request: forest, credits_reserved: 1, attempts: 1 };
const handler = (text: FakeText) => wordListHandler(text, async () => {}, createLogger('silent'));

test('only real, single and different words get into the list', async () => {
  const text = new FakeText({ words: ['Oak', 'oak ', 'pine tree', 'qwrtz', 'ox', 'fern'] }, { words: ['moss', 'OAK', 'leaf', 'river'] });
  assert.deepEqual(await collectWords(text, forest, 4, signal), ['oak', 'fern', 'moss', 'leaf']);
  assert.match(text.inputs[1]!, /already have: oak, fern$/);
});

test('Romanian words lose their accents and skip the English dictionary', async () => {
  const text = new FakeText({ words: ['pădure', 'ghindă', 'țânțar', 'știucă'] });
  assert.deepEqual(await collectWords(text, { ...forest, language: 'romanian' }, 4, signal), ['padure', 'ghinda', 'tantar', 'stiuca']);
});

test('a theme that runs dry ends early and says so', async () => {
  const text = new FakeText({ words: ['oak', 'fern'] });
  const { result, creditsUsed } = await handler(text)(job, signal, noReport);
  assert.deepEqual(result, { words: ['oak', 'fern'], warning: 'We found 2 different words of the 4 you asked for.' });
  assert.deepEqual([creditsUsed, text.inputs.length], [1, 2]);
  await assert.rejects(handler(new FakeText({ words: [] }))(job, signal, noReport), /credit is back/);
});

test('the longest list fits in the database', async () => {
  const longest = [...(await englishWords())].filter((word) => word.length <= 20).sort((a, b) => b.length - a.length).slice(0, 3000);
  const request = WordListOrder.parse({ description: 'forest', puzzles: 200, wordsPerPuzzle: 50 });
  const { result } = await handler(new FakeText({ words: longest }))({ ...job, request }, signal, noReport);
  assert.equal((result as WordListResult).words.length, 2500);
  // Postgres adds a space after each comma.
  assert.ok(JSON.stringify(result).length + 2500 < 65_536);
});
