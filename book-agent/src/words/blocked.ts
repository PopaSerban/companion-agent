import english from 'naughty-words/en.json' with { type: 'json' };
import { toLetters } from './letters.ts';

/** Single words only: phrases cannot be matched against one puzzle entry. */
const blocked = new Set(
  // The list also holds an emoji, which has no letters.
  english.filter((entry) => !entry.includes(' ')).map(toLetters).filter(Boolean),
);

/** Whole-word match, so "class" and "cockatoo" stay allowed. */
export function isBlocked(text: string): boolean {
  return findBlocked(text).length > 0 || blocked.has(toLetters(text));
}

/** The blocked words in a longer text. */
export function findBlocked(text: string): string[] {
  return text.split(/[\s-]+/).filter((part) => blocked.has(toLetters(part)));
}

/** Words that must not show up by accident in the filler letters of a grid. */
export const BLOCKED_IN_GRID: readonly string[] = [...blocked].filter(
  (word) => word.length >= 3 && word.length <= 8,
);

/** Numbers with a hateful or upsetting meaning. */
export const BLOCKED_NUMBERS: readonly string[] = ['1488', '666'];
