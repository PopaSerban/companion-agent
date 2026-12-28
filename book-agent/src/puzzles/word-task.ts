/** One line or game of a puzzle that is a list of words. */
export type WordTask = {
  /** The solution in capitals. */
  answer: string;
  /** What is printed instead of it. */
  printed: string;
  /** The letters at the start of the answer that are filled in. */
  given: string;
  /** Printed after the letters. */
  hint?: string;
};

/** Stands for a letter that the reader fills in. */
export const GAP = '_';

export function toCapitals(word: string): string {
  return word.normalize('NFC').trim().replace(/\s+/g, ' ').toUpperCase();
}
