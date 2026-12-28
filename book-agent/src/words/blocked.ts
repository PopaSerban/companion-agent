import { createRequire } from 'node:module';
import { toLetters } from './letters.ts';

const wordLists = createRequire(import.meta.url)('naughty-words') as Record<string, string[]>;

/** Single words only: phrases cannot be matched against one puzzle entry. */
const blocked = new Set(
  (wordLists['en'] ?? []).filter((entry) => !entry.includes(' ')).map(toLetters),
);

/** Whole-word match, so "class" and "cockatoo" stay allowed. */
export function isBlocked(text: string): boolean {
  return text.split(/[\s-]+/).some((part) => blocked.has(toLetters(part))) || blocked.has(toLetters(text));
}

/** Words that must not show up by accident in the filler letters of a grid. */
export const BLOCKED_IN_GRID: readonly string[] = [...blocked].filter(
  (word) => word.length >= 3 && word.length <= 8,
);
