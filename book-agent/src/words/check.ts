import { isBlocked } from './blocked.ts';
import { readsEitherWay, toLetters } from './letters.ts';

export type WordRules = {
  minLetters: number;
  maxLetters: number;
};

export type Rejection = { word: string; reason: string };

const ALLOWED_CHARACTERS = /^[\p{Script=Latin}\p{M}' -]+$/u;

/**
 * Keeps the words that can go into one puzzle, in the order they were written.
 * `usedLetters` holds the words already used elsewhere in the book.
 */
export function selectWords(
  candidates: readonly string[],
  rules: WordRules,
  usedLetters: ReadonlySet<string>,
): { accepted: string[]; rejected: Rejection[] } {
  const accepted: string[] = [];
  const rejected: Rejection[] = [];

  for (const candidate of candidates) {
    const word = candidate.trim().replace(/\s+/g, ' ');
    const reason = findProblem(word, rules, usedLetters, accepted);
    if (reason) rejected.push({ word, reason });
    else accepted.push(word);
  }
  return { accepted, rejected };
}

function findProblem(
  word: string,
  { minLetters, maxLetters }: WordRules,
  usedLetters: ReadonlySet<string>,
  accepted: readonly string[],
): string | undefined {
  if (!ALLOWED_CHARACTERS.test(word)) return 'has characters that cannot go in a grid';

  const letters = toLetters(word);
  if (letters.length < minLetters) return 'too short';
  if (letters.length > maxLetters) return 'too long';
  if (isBlocked(word)) return 'blocked word';
  if (usedLetters.has(letters)) return 'already used in this book';

  // A word inside another word would be findable in two places.
  const overlap = accepted.find((other) => {
    const otherLetters = toLetters(other);
    return readsEitherWay(otherLetters, letters) || readsEitherWay(letters, otherLetters);
  });
  return overlap && `overlaps with "${overlap}"`;
}
