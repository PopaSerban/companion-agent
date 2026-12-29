/**
 * Writes the same puzzles at every level, for a blind comparison:
 *   node scripts/compare-levels.ts "garden birds" [folder]
 * Judge lists.md first. key.json says which list came from which level, costs.json what each one used.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { PuzzleWords, WordListBook } from '../src/book.ts';
import { createAskClaude, type CallRecord } from '../src/claude.ts';
import { loadPlanPrompt, loadWordPrompts } from '../src/prompts.ts';
import { createRandom, shuffle } from '../src/random.ts';
import { LEVELS, spendingLimit, type Level } from '../src/words/levels.ts';
import { planThemedBook } from '../src/words/plan.ts';
import { editWords, writeWords } from '../src/words/write.ts';

const [theme, folder = 'comparison'] = process.argv.slice(2);
if (!theme) throw new Error('Give a theme, such as "garden birds".');
const settings: WordListBook = {
  kind: 'word-search', slug: 'comparison', theme, audience: 'adults', author: 'Comparison', puzzles: 10,
  wordsPerPuzzle: 18, gridSize: 15, difficulty: 'medium', trim: '8.5x11', paper: 'white', seed: 1,
};

type Result = { level: Level; puzzles: PuzzleWords[]; seconds: number; calls: CallRecord[]; edits: number; problem?: string };

// One plan for all, so only the lists differ.
const { puzzleThemes } = await planThemedBook(settings, false, await loadPlanPrompt(), createAskClaude(async () => {}));
const prompts = await loadWordPrompts();
const results = await Promise.all(LEVELS.map(writeAt));

async function writeAt(level: Level): Promise<Result> {
  const calls: CallRecord[] = [];
  const limit = { maxCostUsd: spendingLimit(level, settings.puzzles), spentUsd: 0 };
  const ask = createAskClaude(async (call) => void calls.push(call), { level, limit });
  const context = { settings, prompts, ask };
  let themes = puzzleThemes;
  let puzzles: PuzzleWords[] = [];
  const store = {
    saveWords: async (done: PuzzleWords[]) => { puzzles = [...done]; },
    saveThemes: async (done: typeof themes) => { themes = done; },
  };
  const start = Date.now();
  const result = { level, calls, edits: 0 };
  const seconds = () => Math.round((Date.now() - start) / 1000);
  try {
    const { edits } = await editWords(context, themes, await writeWords(context, themes, [], store), store);
    return { ...result, puzzles, seconds: seconds(), edits: edits.length };
  } catch (error) {
    return { ...result, puzzles, seconds: seconds(), problem: String(error) };
  }
}

const random = createRandom(Date.now());
const key: Record<string, Record<string, Level>> = {};
const lists = puzzleThemes.map(({ title, scope }, index) => {
  const names = ['A', 'B', 'C'];
  const shuffled = shuffle(results, random);
  key[index + 1] = Object.fromEntries(shuffled.map(({ level }, position) => [names[position]!, level]));
  const entries = shuffled.map(({ puzzles }, position) => {
    const puzzle = puzzles[index];
    return `**${names[position]}** (${puzzle?.title ?? 'missing'}): ${puzzle?.words.join(', ') ?? ''}`;
  });
  return `## ${index + 1}. ${title}\n\n${scope}\n\n${entries.join('\n\n')}\n`;
});
const costs = results.map(({ level, seconds, calls, edits, problem }) => ({
  level, seconds, edits, problem, calls: calls.length,
  inputTokens: calls.reduce((sum, call) => sum + call.inputTokens, 0),
  outputTokens: calls.reduce((sum, call) => sum + call.outputTokens, 0),
  costUsd: calls.reduce((sum, call) => sum + call.costUsd, 0),
  byRole: Object.fromEntries([...new Set(calls.map(({ role }) => role))].map((role) => [
    role, calls.filter((call) => call.role === role).reduce((sum, call) => sum + call.costUsd, 0),
  ])),
}));

await mkdir(folder, { recursive: true });
await writeFile(join(folder, 'lists.md'), lists.join('\n'));
await writeFile(join(folder, 'key.json'), JSON.stringify(key, null, 2));
await writeFile(join(folder, 'costs.json'), JSON.stringify(costs, null, 2));
console.log(costs);
