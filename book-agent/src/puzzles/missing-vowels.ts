import { isBlocked } from '../words/blocked.ts';
import { toLetters } from '../words/letters.ts';
import type { Difficulty } from './difficulty.ts';
import { GAP, toCapitals, type WordTask } from './word-task.ts';

/** Takes the vowels out of each word. Y stays, because it is not always a vowel. */
export function createMissingVowels({ words, difficulty }: { words: readonly string[]; difficulty: Difficulty }): WordTask[] {
  const tasks = words.map(toCapitals).map((answer): WordTask => {
    const vowels = [...answer].filter(isVowel).length;
    const printed = difficulty === 'easy' ? [...answer].map((letter) => (isVowel(letter) ? GAP : letter)).join('') : withoutVowels(answer);
    return { answer, printed, given: '', ...(difficulty === 'medium' && { hint: `+${vowels}` }) };
  });
  const problems = findMissingVowelProblems(tasks);
  if (problems.length > 0) throw new Error(`This missing vowels puzzle does not work: ${problems.join(', ')}.`);
  return tasks;
}

/** Puts the vowels back into the printed letters and compares the result with the answer. */
export function findMissingVowelProblems(tasks: readonly WordTask[]): string[] {
  const problems: string[] = [];
  const seen = new Map<string, string>();
  for (const { answer, printed, hint } of tasks) {
    const problem = findVowelProblem(answer);
    if (problem) problems.push(`"${answer}" ${problem}`);
    const left = [...printed];
    let missing = 0;
    for (const letter of answer) {
      if (!isVowel(letter)) {
        if (left.shift() !== letter) problems.push(`"${printed}" does not fit "${answer}"`);
        continue;
      }
      missing++;
      if (left[0] === GAP) left.shift();
    }
    if (left.length > 0) problems.push(`"${printed}" does not fit "${answer}"`);
    if (printed.includes(GAP) && printed.split(GAP).length - 1 !== missing) problems.push(`"${printed}" has the wrong number of gaps`);
    if (hint !== undefined && hint !== `+${missing}`) problems.push(`"${answer}" has ${missing} vowels, not ${hint}`);
    if (seen.has(printed)) problems.push(`"${seen.get(printed)}" and "${answer}" look the same without vowels`);
    seen.set(printed, answer);
  }
  return [...new Set(problems)];
}

/** Why a word cannot be solved, or not be printed, without its vowels. */
export function findVowelProblem(word: string): string | undefined {
  const letters = toCapitals(word);
  if (![...letters].some(isVowel)) return 'has no vowels';
  const parts = letters.split(/[\s-]+/).map((part) => toLetters(part).replace(/[AEIOU]/g, ''));
  if (parts.some((part) => part === '')) return 'has a word with only vowels';
  if (parts.join('').length < 2) return 'has too few consonants';
  return isBlocked(withoutVowels(letters)) ? 'turns into a blocked word' : undefined;
}

export function withoutVowels(word: string): string {
  return [...toCapitals(word)].filter((letter) => !isVowel(letter)).join('');
}

/** Accents do not matter: É is an E. */
function isVowel(letter: string): boolean {
  return /^[AEIOU]/.test(toLetters(letter));
}
