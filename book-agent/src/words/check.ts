import type { PuzzleKind } from '../puzzles/difficulty.ts';
import { longestWordThatFits, type Shape } from '../puzzles/shapes.ts';
import { isBlocked } from './blocked.ts';
import { readsEitherWay, toLetters } from './letters.ts';

export type WordRules = {
  minLetters: number;
  maxLetters: number;
  /** Two words from the same letters would have the same scramble. */
  noAnagrams?: boolean;
};

const MIN_LETTERS = 4;
const MAX_LETTERS = 14;

/** The rules for the words of one kind of book. Only puzzles with a grid limit the length further. */
export function wordRules(
  { kind, gridSize = MAX_LETTERS, shape }: { kind?: PuzzleKind; gridSize?: number; shape?: Shape | undefined },
): WordRules {
  const longest = shape ? longestWordThatFits(shape, gridSize) : gridSize;
  return { minLetters: MIN_LETTERS, maxLetters: Math.min(MAX_LETTERS, longest), ...(kind === 'word-scramble' && { noAnagrams: true }) };
}

export type Rejection = { word: string; reason: string };

const ALLOWED_CHARACTERS = /^[\p{Script=Latin}\p{M}' -]+$/u;

export type ExistingWords = {
  /** Words already chosen for this puzzle. */
  inPuzzle: readonly string[];
  /** Words of the whole book, in grid letters. */
  inBook: ReadonlySet<string>;
};

/** Keeps the candidates that can join the puzzle, in the order they were written. */
export function selectWords(
  candidates: readonly string[],
  rules: WordRules,
  existing: ExistingWords,
): { accepted: string[]; rejected: Rejection[] } {
  const accepted: string[] = [];
  const rejected: Rejection[] = [];

  for (const candidate of candidates) {
    const word = candidate.trim().replace(/\s+/g, ' ');
    const reason = findProblem(word, rules, existing.inBook, [...existing.inPuzzle, ...accepted]);
    if (reason) rejected.push({ word, reason });
    else accepted.push(word);
  }
  return { accepted, rejected };
}

function findProblem(
  word: string,
  { minLetters, maxLetters, noAnagrams }: WordRules,
  inBook: ReadonlySet<string>,
  inPuzzle: readonly string[],
): string | undefined {
  if (!ALLOWED_CHARACTERS.test(word)) return 'has characters that cannot go in a grid';

  const letters = toLetters(word);
  if (letters.length < minLetters) return `too short, ${minLetters} letters at least`;
  if (letters.length > maxLetters) return `too long, ${maxLetters} letters at most`;
  if (isBlocked(word)) return 'blocked word';
  if (inBook.has(letters)) return 'already used in this book';

  const sorted = [...letters].sort().join('');
  const anagram = noAnagrams && inPuzzle.find((other) => [...toLetters(other)].sort().join('') === sorted);
  if (anagram && toLetters(anagram) !== letters) return `has the same letters as "${anagram}"`;

  // A word inside another word would be findable in two places.
  const overlap = inPuzzle.find((other) => {
    const otherLetters = toLetters(other);
    return readsEitherWay(otherLetters, letters) || readsEitherWay(letters, otherLetters);
  });
  if (overlap === undefined) return undefined;
  return toLetters(overlap) === letters ? 'already in this puzzle' : `overlaps with "${overlap}"`;
}
