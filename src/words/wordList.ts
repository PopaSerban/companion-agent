import type { Logger } from 'pino';
import { z } from 'zod';
import { HttpError } from '../http/errors.ts';
import type { Handler } from '../jobs/worker.ts';
import type { TextModel } from '../text/textModel.ts';
import { englishWords } from './dictionary.ts';

export const WORD_LIST = 'word_list';
export const WORD_LIST_CREDITS = 1;

export const WordListOrder = z.object({
  description: z.string().trim().min(1).max(2000),
  puzzles: z.number().int().min(1).max(200).default(50),
  wordsPerPuzzle: z.number().int().min(1).max(50).default(20),
  language: z.enum(['english', 'romanian']).default('english'),
});
export type WordListRequest = z.output<typeof WordListOrder>;
export type WordListResult = { words: string[]; warning?: string };

/** More would not fit in the 64 KB that a job may hold. */
const MOST_WORDS = 2500;
const PER_QUESTION = 200;
/** When a theme runs dry, the model mostly repeats itself. */
const FEW_NEW = 10;

const Answer = z.object({ words: z.array(z.string()) });

const instructions = (language: string) => `You collect words for word search puzzles.

Write ${PER_QUESTION} ${language} words for the theme you get.
- Each one is a single real word of 3 to 20 letters, with a clear link to the theme.
- Use the basic form, and only one form of each word.
- Skip names, abbreviations and every word on the list of words we already have.`;

/** Puzzles use the letters A to Z, so "pădure" becomes "padure". */
const plainLetters = (word: string) => word.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();

/** Asks for words in portions until there are enough or the theme has no more. */
export async function collectWords(text: TextModel, { description, language }: WordListRequest, wanted: number, signal: AbortSignal): Promise<string[]> {
  const dictionary = language === 'english' ? await englishWords() : null;
  const isUsable = (word: string) => /^[a-z]{3,20}$/.test(word) && (!dictionary || dictionary.has(word));
  const words = new Set<string>();
  const mostQuestions = Math.ceil(wanted / PER_QUESTION) * 2 + 1;

  for (let asked = 0, dry = 0; words.size < wanted && asked < mostQuestions && dry < 2; asked++) {
    signal.throwIfAborted();
    const input = `Theme: ${description}\n\nWords we already have: ${[...words].join(', ') || 'none'}`;
    const answer = await text.ask({ instructions: instructions(language), input, answer: Answer }, signal);
    const before = words.size;
    answer.words.map(plainLetters).filter(isUsable).forEach((word) => words.add(word));
    dry = words.size - before < FEW_NEW ? dry + 1 : 0;
  }
  return [...words].slice(0, wanted);
}

export function wordListHandler(text: TextModel, countWork: (userId: string, count: number) => Promise<void>, logger: Logger): Handler {
  return async (job, signal) => {
    const request = job.request as WordListRequest;
    const asked = request.puzzles * request.wordsPerPuzzle;
    const words = await collectWords(text, request, Math.min(asked, MOST_WORDS), signal);
    if (words.length === 0) throw new HttpError(502, 'generation_failed', 'We found no words for this theme. Your credit is back.');
    await countWork(job.owner_id, 1).catch((error: unknown) => logger.warn({ err: error, job: job.id }, 'could not count the word list'));

    const warning = words.length < asked ? `We found ${words.length} different words of the ${asked} you asked for.` : undefined;
    const result: WordListResult = { words, ...(warning && { warning }) };
    return { result, creditsUsed: job.credits_reserved };
  };
}
