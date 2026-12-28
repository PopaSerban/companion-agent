import type { PuzzleText } from '../book.ts';
import { findBlocked } from './blocked.ts';
import { toLetters } from './letters.ts';

/** Room for one or two sentences. */
export const MAX_TEXT_LENGTH = 180;
/**
 * In theory about 28 letters of English are enough for a code like this to have only one solution.
 * Twice as many also give a person enough repeated letters to work with.
 */
export const MIN_TEXT_LETTERS = 60;
/** Two texts in one book may not share this many words in a row. */
const REPEATED_WORDS = 5;
const PRINTABLE = /^[A-Za-z .,;:!?'’()–—-]+$/;

/** Why a text cannot be a cryptogram, or nothing. */
export function findTextProblem(text: string): string | undefined {
  if (/["“”„«»]/.test(text)) return 'has quotation marks, and a quote needs its source and permission';
  if (/\d/.test(text)) return 'has digits, which cannot be put into code. Write numbers as words';
  if (!PRINTABLE.test(text)) return 'has characters other than English letters and punctuation';
  if (text.length > MAX_TEXT_LENGTH) return `is too long, ${MAX_TEXT_LENGTH} characters at most`;
  const letters = toLetters(text).length;
  if (letters < MIN_TEXT_LETTERS) return `is too short, ${MIN_TEXT_LETTERS} letters at least`;
  const [blocked] = findBlocked(text.replace(/[^A-Za-z\s-]/g, ''));
  return blocked ? `has the blocked word "${blocked}"` : undefined;
}

/** Keeps the texts that can be printed and repeat nothing from this book. */
export function selectTexts(
  candidates: readonly PuzzleText[], inBook: readonly PuzzleText[],
): { accepted: PuzzleText[]; rejected: { text: string; reason: string }[] } {
  const accepted: PuzzleText[] = [];
  const rejected: { text: string; reason: string }[] = [];
  const used = new Set(inBook.flatMap(({ text }) => wordRuns(text)));
  for (const candidate of candidates) {
    const [title, text] = [tidy(candidate.title), tidy(candidate.text)];
    const reason = findTextProblem(text) ?? (wordRuns(text).some((run) => used.has(run)) ? 'repeats another text in this book' : undefined);
    if (reason) {
      rejected.push({ text, reason });
      continue;
    }
    accepted.push({ title, text });
    for (const run of wordRuns(text)) used.add(run);
  }
  return { accepted, rejected };
}

function wordRuns(text: string): string[] {
  const words = text.toLowerCase().split(/[^a-z'’]+/).filter(Boolean);
  return words.slice(REPEATED_WORDS - 1).map((_, index) => words.slice(index, index + REPEATED_WORDS).join(' '));
}

const tidy = (text: string) => text.trim().replace(/\s+/g, ' ');
