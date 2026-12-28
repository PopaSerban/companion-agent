import { readFile } from 'node:fs/promises';
import wordListPath from 'word-list';

let words: Promise<Set<string>> | undefined;

/** About 275,000 English words, read from disk the first time somebody needs them. */
export function englishWords(): Promise<Set<string>> {
  words ??= readFile(wordListPath, 'utf8').then((text) => new Set(text.split('\n')));
  return words;
}
