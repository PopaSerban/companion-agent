import { readFile } from 'node:fs/promises';
import wordListPath from 'word-list';
import { z } from 'zod';
import type { PuzzleTheme, WordListBook } from '../book.ts';
import { tag, type AskClaude } from '../claude.ts';
import type { Rejection } from './check.ts';
import { toLetters } from './letters.ts';

export type ReviewPrompts = { theme: string; safety: string };
export type ReviewList = { number: number; theme: PuzzleTheme; words: readonly string[] };
export type Flags = {
  /** Wrong for one puzzle, but maybe right for another. */
  offTheme: Rejection[];
  /** Wrong for the whole book. */
  unsafe: Rejection[];
};

const flagsSchema = <const Reasons extends readonly [string, ...string[]]>(reasons: Reasons) =>
  z.strictObject({ flags: z.array(z.strictObject({ number: z.int(), word: z.string(), reason: z.enum(reasons) })) });

const THEME_REASONS = {
  off_theme: 'does not belong under this title',
  too_general: 'fits almost any theme',
  unknown: 'this audience would not know it',
} as const;
const SAFETY_REASONS = {
  unsuitable: 'not suitable for this audience',
  brand: 'a brand, a title, a character or a real person',
  spelling: 'misspelled or not a real word',
  duplicate: 'another form of a word in the same list',
} as const;
const themeFlags = flagsSchema(['off_theme', 'too_general', 'unknown']);
const safetyFlags = flagsSchema(['unsuitable', 'brand', 'spelling', 'duplicate']);

/** Two readers with one narrow question each. Neither knows who wrote the words. */
export async function reviewWords(
  { audience }: Pick<WordListBook, 'audience'>, lists: readonly ReviewList[], prompts: ReviewPrompts, ask: AskClaude,
): Promise<Map<number, Flags>> {
  const input = [tag('audience', audience), ...lists.map(formatList)].join('\n');
  const unusual = await notInDictionary(lists.flatMap(({ words }) => words));
  const [theme, safety] = await Promise.all([
    ask({ role: 'themeCheck', instructions: prompts.theme, input, schema: themeFlags }),
    ask({
      role: 'safetyCheck', instructions: prompts.safety, schema: safetyFlags,
      input: [input, tag('not_in_dictionary', unusual.join(', '))].join('\n'),
    }),
  ]);
  return new Map(lists.map(({ number }) => [number, {
    offTheme: theme.flags.filter((flag) => flag.number === number)
      .map(({ word, reason }) => ({ word, reason: THEME_REASONS[reason] })),
    unsafe: safety.flags.filter((flag) => flag.number === number)
      .map(({ word, reason }) => ({ word, reason: SAFETY_REASONS[reason] })),
  }]));
}

function formatList({ number, theme, words }: ReviewList): string {
  return [
    `<puzzle number="${number}">`,
    tag('title', theme.title),
    tag('scope', theme.scope),
    tag('words', words.join(', ')),
    '</puzzle>',
  ].join('\n');
}

let dictionary: Promise<Set<string>> | undefined;

/** Only a hint for the reviewer: good words such as "Dibber" may be missing from the dictionary too. */
async function notInDictionary(words: readonly string[]): Promise<string[]> {
  dictionary ??= readFile(wordListPath, 'utf8').then((text) => new Set(text.split('\n')));
  const known = await dictionary;
  return words.filter((word) => word.split(/[\s-]+/).some((part) => !known.has(toLetters(part).toLowerCase())));
}
