import { createRandom, shuffle, type Random } from '../random.ts';
import { isBlocked } from '../words/blocked.ts';
import type { Difficulty } from './difficulty.ts';

/** One line of a puzzle that is a list of words. */
export type WordTask = {
  /** The solution in capitals. */
  answer: string;
  /** What is printed instead of it. */
  printed: string;
  /** The letters at the start of the answer that are filled in. */
  given: string;
};

const MAX_TRIES = 200;
const LETTER = /\p{L}/u;

/** Mixes the letters inside each word. Spaces, hyphens and apostrophes stay where they are. */
export function createWordScramble({ words, difficulty, seed }: { words: readonly string[]; difficulty: Difficulty; seed: number }): WordTask[] {
  const random = createRandom(seed);
  const answers = words.map(toCapitals);
  const tasks = answers.map((answer, index) => {
    const isGiven = difficulty === 'easy' || (difficulty === 'medium' && index % 3 === 0);
    return { answer, printed: scramble(answer, answers, random), given: isGiven ? [...answer][0]! : '' };
  });
  const problems = findScrambleProblems(tasks);
  if (problems.length > 0) throw new Error(`This word scramble does not work: ${problems.join(', ')}.`);
  return tasks;
}

/** Compares the printed letters with the answers, without using the code that mixed them. */
export function findScrambleProblems(tasks: readonly WordTask[]): string[] {
  const problems: string[] = [];
  const seen = new Map<string, string>();
  for (const { answer, printed, given } of tasks) {
    if (printed === answer) problems.push(`"${answer}" is not mixed`);
    const parts = answer.split(/(\P{L}+)/u);
    const printedParts = printed.split(/(\P{L}+)/u);
    if (parts.map(sortLetters).join('|') !== printedParts.map(sortLetters).join('|')) {
      problems.push(`"${printed}" does not have the letters of "${answer}"`);
    }
    if (!answer.startsWith(given)) problems.push(`"${answer}" does not start with "${given}"`);
    if (isBlocked(printed)) problems.push(`"${answer}" turned into a blocked word`);
    // Two answers from the same letters would each solve both lines.
    const letters = parts.map(sortLetters).join('|');
    if (seen.has(letters)) problems.push(`"${seen.get(letters)}" and "${answer}" have the same letters`);
    seen.set(letters, answer);
    if (tasks.some((other) => other.answer === printed)) problems.push(`"${printed}" is the answer of another line`);
  }
  return [...new Set(problems)];
}

export function toCapitals(word: string): string {
  return word.normalize('NFC').trim().replace(/\s+/g, ' ').toUpperCase();
}

function scramble(answer: string, answers: readonly string[], random: Random): string {
  const parts = answer.split(/(\P{L}+)/u);
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    const mixed = parts.map((part) => (LETTER.test(part) ? mix(part, random) : part)).join('');
    if (!answers.includes(mixed) && !isBlocked(mixed)) return mixed;
  }
  throw new Error(`The letters of "${answer}" cannot be mixed. Use another word.`);
}

/** Every word of a phrase changes, unless all of its letters are the same or it has only one. */
function mix(word: string, random: Random): string {
  const letters = [...word];
  if (new Set(letters).size === 1) return word;
  for (;;) {
    const mixed = shuffle(letters, random).join('');
    if (mixed !== word) return mixed;
  }
}

function sortLetters(part: string): string {
  return LETTER.test(part) ? [...part].sort().join('') : part;
}
