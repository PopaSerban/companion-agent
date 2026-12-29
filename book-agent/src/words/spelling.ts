import { readDictionaries } from '#dictionaries';
import nspell from 'nspell';

type Checker = ReturnType<typeof nspell>;
export type Misspelling = { word: string; suggestion?: string };

/** Words of puzzle and coloring books that both dictionaries miss. */
const OUR_WORDS = ['kawaii', 'treehouse', 'wordsearch', 'zentangle'];

/** Building the word tables takes a moment, so it happens once. */
let checkers: Promise<Checker[]> | undefined;

async function loadCheckers(): Promise<Checker[]> {
  const decoder = new TextDecoder();
  const dictionaries = await readDictionaries();
  return dictionaries.map(({ aff, dic }) => nspell(decoder.decode(aff), decoder.decode(dic)));
}

/** A text with more unknown words than this is in another language, not full of mistakes. */
const MAX_UNKNOWN_SHARE = 0.4;

/**
 * Words that are neither American nor British English. `known` holds texts whose words are right, such as names.
 * Only a hint: a correct name or invented word can be missing from every dictionary. Nothing is found in a text
 * that is not English.
 */
export async function findMisspellings(text: string, known: readonly string[] = []): Promise<Misspelling[]> {
  const languages = await (checkers ??= loadCheckers());
  const knownWords = new Set([...OUR_WORDS, ...wordsOf(known.join(' ')).map((word) => word.toLowerCase())]);
  const isKnown = (word: string) => knownWords.has(word.toLowerCase().replace(/'s$/, ''));
  // The dictionaries have "Sudoku" with a capital only.
  const isEnglish = (word: string) =>
    [word, word[0]!.toUpperCase() + word.slice(1)].some((form) => languages.some((language) => language.correct(form)));

  const words = [...new Set(wordsOf(text))].filter((word) => !isKnown(word));
  const unknown = words.filter((word) => !isEnglish(word));
  if (unknown.length > 1 && unknown.length / words.length > MAX_UNKNOWN_SHARE) return [];
  return unknown.map((word) => {
    const [suggestion] = languages[0]!.suggest(word);
    return suggestion ? { word, suggestion } : { word };
  });
}

/** Words with a digit, such as "3D", and single letters are not checked. */
function wordsOf(text: string): string[] {
  return (text.replaceAll('’', "'").match(/[\p{L}\p{M}\d]+(?:'[\p{L}\p{M}]+)*/gu) ?? []).filter((word) => word.length > 1 && !/\d/.test(word));
}
