import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Connection } from '../book-agent/src/claude.ts';
import { createLogger } from '../src/http/logging.ts';
import type { Job } from '../src/jobs/jobStore.ts';
import { ThemedListsOrder, themedListCredits, themedListsHandler, type ThemedListsResult } from '../src/words/themedLists.ts';

const { signal } = new AbortController();
const request = ThemedListsOrder.parse({ theme: 'forest', puzzles: 20, wordsPerPuzzle: 6, level: 'expert' });
const job: Job = { id: 'job', owner_id: 'ana', kind: 'themed_word_lists', request, credits_reserved: 6, attempts: 1 };

/** Eight letters that hold no other word of this test. */
let made = 0;
const makeWord = () => {
  const number = made++;
  return `Q${[1, 6, 36, 216].map((step) => 'BDGLMR'[Math.floor(number / step) % 6]).join('A')}`;
};

/** Answers like Claude would. Stops working after the given number of writing requests. */
function fakeClaude(lastWriting = Infinity) {
  const work = { plans: 0, writings: 0 };
  const connection: Connection = async (_choice, _instructions, prompt, schema) => {
    const numbers = [...prompt.matchAll(/<puzzle number="(\d+)">/g)].map(([, number]) => Number(number));
    const themes = Array.from({ length: 20 }, (_, index) => ({ title: `Theme ${index + 1}`, scope: 'What belongs here.' }));
    const answers = [
      { title: 'Forest Word Search', subtitle: 'For quiet evenings', backCoverText: 'Twenty puzzles about the forest, with all solutions.', puzzleThemes: themes },
      { puzzles: numbers.map((number) => ({ number, words: Array.from({ length: 12 }, makeWord) })) },
      { flags: [] },
      { weakWords: [], repeatedThemes: [] },
    ];
    const answer = answers.find((candidate) => schema.safeParse(candidate).success);
    if (answer === answers[0]) work.plans++;
    if (answer === answers[1] && ++work.writings > lastWriting) throw new Error('Claude is down');
    return { answer, model: 'fake', inputTokens: 1, outputTokens: 1, costUsd: 0.01 };
  };
  return { work, connect: () => connection };
}

function run(claude: ReturnType<typeof fakeClaude>, result?: unknown) {
  const reports: object[] = [];
  const handler = themedListsHandler(claude.connect, async () => {}, createLogger('silent'));
  const outcome = handler({ ...job, result }, signal, (progress) => reports.push(structuredClone(progress)));
  return { outcome, reports };
}

test('every puzzle gets a title and its own words', async () => {
  const { result, creditsUsed } = await run(fakeClaude()).outcome;
  const { total, puzzles, warning } = result as ThemedListsResult;
  assert.deepEqual([total, puzzles.length, warning, creditsUsed], [20, 20, undefined, 6]);
  assert.equal(new Set(puzzles.flatMap(({ words }) => words)).size, 20 * 6);
});

test('an early stop delivers the finished puzzles, and only those cost credits', async () => {
  const { result, creditsUsed } = await run(fakeClaude(2)).outcome;
  assert.equal((result as ThemedListsResult).puzzles.length, 10);
  assert.match((result as ThemedListsResult).warning!, /10 of 20/);
  assert.equal(creditsUsed, 3);
  await assert.rejects(run(fakeClaude(0)).outcome, /credits are back/);
});

test('another server continues without paying for the plan or the finished puzzles again', async () => {
  const { outcome, reports } = run(fakeClaude(2));
  await outcome;
  const next = fakeClaude();
  const { result } = await run(next, reports.at(-1)).outcome;
  assert.equal((result as ThemedListsResult).puzzles.length, 20);
  assert.deepEqual(next.work, { plans: 0, writings: 2 });
});

test('small orders cost at least one credit', () => {
  assert.deepEqual([1, 25, 26, 100].map((puzzles) => themedListCredits('smart', puzzles)), [1, 1, 2, 4]);
  assert.deepEqual([1, 10, 50, 100].map((puzzles) => themedListCredits('expert', puzzles)), [1, 3, 15, 30]);
});
