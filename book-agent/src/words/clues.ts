import type { CrosswordEntry } from '../puzzles/crossword.ts';
import { isBlocked } from './blocked.ts';
import { selectWords, type ExistingWords, type Rejection, type WordRules } from './check.ts';
import { toLetters } from './letters.ts';

export const MAX_CLUE_LENGTH = 80;
const MIN_ANSWER_LETTERS = 3;
const MAX_ANSWER_LETTERS = 14;
/** What the fonts in the book can print. */
const PRINTABLE = /^[\p{Script=Latin}\p{M}\p{Nd} .,;:!?'"‘’“”()&%/–—…°-]+$/u;

export function answerRules({ gridSize }: { gridSize: number }): WordRules {
  return { minLetters: MIN_ANSWER_LETTERS, maxLetters: Math.min(MAX_ANSWER_LETTERS, gridSize) };
}

/** Keeps the answers that can join the puzzle and have a usable clue. */
export function selectClues(
  candidates: readonly CrosswordEntry[], rules: WordRules, existing: ExistingWords,
): { accepted: CrosswordEntry[]; rejected: Rejection[] } {
  const rejected: Rejection[] = [];
  const withClue = candidates
    .map(({ answer, clue }) => ({ answer: tidy(answer), clue: tidy(clue) }))
    .filter((entry) => {
      const reason = findClueProblem(entry);
      if (reason) rejected.push({ word: entry.answer, reason });
      return !reason;
    });
  const words = selectWords(withClue.map(({ answer }) => answer), rules, existing);
  const accepted = words.accepted.map((word) => withClue.find(({ answer }) => answer === word)!);
  return { accepted, rejected: [...rejected, ...words.rejected] };
}

function findClueProblem({ answer, clue }: CrosswordEntry): string | undefined {
  if (clue === '') return 'has no clue';
  if (clue.length > MAX_CLUE_LENGTH) return `its clue is too long, ${MAX_CLUE_LENGTH} characters at most`;
  if (!PRINTABLE.test(clue)) return 'its clue has characters that cannot be printed';
  if (isBlocked(clue)) return 'its clue has a blocked word';
  const answerWords = answer.split(/[\s-]+/).map(toLetters).filter((word) => word.length >= 3);
  const clueWords = clue.split(/[^\p{L}\p{M}'’]+/u).map(toLetters);
  // "Birds" gives "Bird" away, but "Scarf" does not give "Car" away.
  const givesAway = answerWords.some((word) => clueWords.some((other) => other.startsWith(word)));
  return givesAway || toLetters(clue) === toLetters(answer) ? 'its clue contains the answer' : undefined;
}

const tidy = (text: string) => text.trim().replace(/\s+/g, ' ');
