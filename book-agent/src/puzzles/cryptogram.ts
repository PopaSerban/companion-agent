import { createRandom, shuffle } from '../random.ts';

const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
/** Given letters are chosen among this many of the most common ones, so each of them helps. */
const HELPFUL_LETTERS = 8;

export type Cryptogram = {
  /** The solution in capitals, with its spaces and punctuation. */
  text: string;
  /** What is printed. */
  coded: string;
  /** Letters of the solution that are filled in from the start. */
  given: string[];
};

/** Swaps every letter for another one. The same letter always becomes the same letter, and never itself. */
export function createCryptogram({ text, given, seed }: { text: string; given: number; seed: number }): Cryptogram {
  const random = createRandom(seed);
  const solution = text.toUpperCase();
  // Each letter becomes the next one in a shuffled circle, so none can stay the same.
  const circle = shuffle(ALPHABET, random);
  const code = new Map(circle.map((letter, index) => [letter, circle[(index + 1) % circle.length]!]));
  const coded = [...solution].map((letter) => code.get(letter) ?? letter).join('');
  const cryptogram = { text: solution, coded, given: shuffle(commonLetters(solution), random).slice(0, given).sort() };

  const problems = findCryptogramProblems(cryptogram);
  if (problems.length > 0) throw new Error(`This cryptogram is wrong: ${problems.join(', ')}.`);
  return cryptogram;
}

/** Reads the printed puzzle back and compares it with its solution, without using the code that made it. */
export function findCryptogramProblems({ text, coded, given }: Cryptogram): string[] {
  const problems = new Set<string>();
  if (text.length !== coded.length) return ['the puzzle and its solution differ in length'];
  const meanings = new Map<string, string>();
  const codes = new Map<string, string>();
  [...coded].forEach((sign, index) => {
    const letter = text[index]!;
    if (!isLetter(letter) || !isLetter(sign)) {
      if (letter !== sign) problems.add(`"${sign}" stands where the solution has "${letter}"`);
      return;
    }
    if (letter === sign) problems.add(`${letter} stands for itself`);
    if ((meanings.get(sign) ?? letter) !== letter) problems.add(`${sign} stands for two letters`);
    if ((codes.get(letter) ?? sign) !== sign) problems.add(`${letter} has two codes`);
    meanings.set(sign, letter);
    codes.set(letter, sign);
  });
  for (const letter of given) if (!codes.has(letter)) problems.add(`the given letter ${letter} is not in the text`);
  return [...problems];
}

export function isLetter(character: string): boolean {
  return /^[A-Z]$/.test(character);
}

function commonLetters(text: string): string[] {
  const counts = new Map<string, number>();
  for (const letter of [...text].filter(isLetter)) counts.set(letter, (counts.get(letter) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1]).slice(0, HELPFUL_LETTERS).map(([letter]) => letter);
}
