import type { NumberSearchSettings } from '../book.ts';
import { longestWordThatFits } from '../puzzles/shapes.ts';
import { createRandom, type Random } from '../random.ts';
import type { Rejection } from './check.ts';
import { BLOCKED_NUMBERS } from './blocked.ts';
import { readsEitherWay, toDigits } from './letters.ts';

/** Shorter numbers come up among the filler digits by accident. */
const MIN_DIGITS = 4;
const MAX_DIGITS = 14;
const MAX_MADE_DIGITS = 8;

export function numberRules({ gridSize, shape }: Pick<NumberSearchSettings, 'gridSize' | 'shape'>): { minDigits: number; maxDigits: number } {
  return { minDigits: MIN_DIGITS, maxDigits: Math.min(MAX_DIGITS, shape ? longestWordThatFits(shape, gridSize) : gridSize) };
}

/** Keeps the numbers of a typed list that can share one grid, in their order. */
export function selectNumbers(
  candidates: readonly string[], { minDigits, maxDigits }: ReturnType<typeof numberRules>, inPuzzle: readonly string[] = [],
): { accepted: string[]; rejected: Rejection[] } {
  const accepted: string[] = [];
  const rejected: Rejection[] = [];
  for (const candidate of candidates) {
    const word = candidate.trim();
    const digits = toDigits(word);
    const overlap = [...inPuzzle, ...accepted].find((other) =>
      readsEitherWay(toDigits(other), digits) || readsEitherWay(digits, toDigits(other)));
    const reason = !/^[\d .,:/+()-]+$/.test(word) ? 'is not a number'
      : digits.length < minDigits ? `too short, ${minDigits} digits at least`
      : digits.length > maxDigits ? `too long, ${maxDigits} digits at most`
      : BLOCKED_NUMBERS.some((blocked) => readsEitherWay(digits, blocked)) ? 'blocked number'
      : overlap ? `overlaps with "${overlap}"` : undefined;
    if (reason) rejected.push({ word, reason });
    else accepted.push(word);
  }
  return { accepted, rejected };
}

/** Made-up numbers of different lengths for one puzzle. */
export function makeNumbers(settings: Pick<NumberSearchSettings, 'gridSize' | 'shape' | 'wordsPerPuzzle'>, seed: number): string[] {
  const random = createRandom(seed);
  const rules = numberRules(settings);
  const longest = Math.min(MAX_MADE_DIGITS, rules.maxDigits);
  let numbers: string[] = [];
  while (numbers.length < settings.wordsPerPuzzle) {
    const made = makeNumber(rules.minDigits + Math.floor(random() * (longest - rules.minDigits + 1)), random);
    numbers = [...numbers, ...selectNumbers([made], rules, numbers).accepted];
  }
  return numbers;
}

/** Never starts with a zero, which would look like a mistake. */
function makeNumber(digits: number, random: Random): string {
  return Array.from({ length: digits }, (_, index) => (index === 0 ? 1 + Math.floor(random() * 9) : Math.floor(random() * 10))).join('');
}
