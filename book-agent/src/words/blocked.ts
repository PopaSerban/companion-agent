import english from 'naughty-words/en.json' with { type: 'json' };
import { toLetters } from './letters.ts';

/** Single words only: phrases cannot be matched against one puzzle entry. */
const blocked = new Set(
  english.filter((entry) => !entry.includes(' ')).map(toLetters),
);

/** Whole-word match, so "class" and "cockatoo" stay allowed. */
export function isBlocked(text: string): boolean {
  return text.split(/[\s-]+/).some((part) => blocked.has(toLetters(part))) || blocked.has(toLetters(text));
}

/** Words that must not show up by accident in the filler letters of a grid. */
export const BLOCKED_IN_GRID: readonly string[] = [...blocked].filter(
  (word) => word.length >= 3 && word.length <= 8,
);
