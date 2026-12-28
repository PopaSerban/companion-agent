import { toLetters } from '../words/letters.ts';
import type { Difficulty } from './difficulty.ts';
import { GAP, toCapitals, type WordTask } from './word-task.ts';

/** Head, body, two arms and two legs. */
export const WRONG_GUESSES = 6;
/** With fewer, the letters that are filled in would give the word away. */
export const MIN_DIFFERENT_LETTERS = 4;

/** Hides the letters of each word. A letter that is filled in shows in every place where it occurs, as in the game. */
export function createHangman({ words, difficulty }: { words: readonly string[]; difficulty: Difficulty }): WordTask[] {
  const tasks = words.map(toCapitals).map((answer) => {
    const letters = toLetters(answer);
    const shown: string[] = { easy: [letters[0]!, letters.at(-1)!], medium: [letters[0]!], hard: [] }[difficulty];
    const printed = [...answer].map((letter) => (toLetters(letter) && !shown.includes(toLetters(letter)) ? GAP : letter)).join('');
    return { answer, printed, given: '' };
  });
  const problems = findHangmanProblems(tasks);
  if (problems.length > 0) throw new Error(`This hangman page does not work: ${problems.join(', ')}.`);
  return tasks;
}

/** Plays the printed words with the letters of the answers. */
export function findHangmanProblems(tasks: readonly WordTask[]): string[] {
  const problems: string[] = [];
  const seen = new Set<string>();
  for (const { answer, printed } of tasks) {
    const letters = [...answer];
    const signs = [...printed];
    if (signs.length !== letters.length || signs.some((sign, index) => sign !== GAP && sign !== letters[index])) {
      problems.push(`"${printed}" does not fit "${answer}"`);
      continue;
    }
    const hidden = new Set(letters.filter((_, index) => signs[index] === GAP).map(toLetters));
    const shown = letters.filter((_, index) => signs[index] !== GAP).map(toLetters);
    if (shown.some((letter) => hidden.has(letter))) problems.push(`"${printed}" shows a letter in one place and hides it in another`);
    // Players cross out one letter of the alphabet for each guess.
    if ([...hidden].some((letter) => !/^[A-Z]$/.test(letter))) problems.push(`"${answer}" has a letter that is not in the alphabet`);
    if (hidden.size < 2) problems.push(`"${printed}" gives the answer away`);
    if (seen.has(answer)) problems.push(`"${answer}" is there twice`);
    seen.add(answer);
  }
  return problems;
}
