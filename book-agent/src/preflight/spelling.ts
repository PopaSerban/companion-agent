import { findMisspellings } from '../words/spelling.ts';
import type { Check } from './check.ts';

/** `known` holds words that are right although no dictionary has them, such as the author's name. */
export async function checkSpelling(texts: readonly (string | undefined)[], known: readonly string[]): Promise<Check> {
  const found = await findMisspellings(texts.filter(Boolean).join('\n'), known);
  if (found.length === 0) return { name: 'Spelling', passed: true, detail: 'every word on the cover is in a dictionary' };
  return {
    name: 'Spelling',
    passed: false,
    detail: found.map(({ word, suggestion }) => `"${word}"${suggestion ? `, perhaps "${suggestion}"` : ''}`).join('; '),
    fix: 'Correct plan.json. If a word is right, add it to "knownWords" in book.json. Then build again.',
  };
}
