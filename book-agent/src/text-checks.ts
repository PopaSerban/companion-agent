/** Checks for words. Apart from the rest, because the dictionaries are large. */
export { checkSpelling } from './preflight/spelling.ts';
export { findKnownNames } from './words/known-names.ts';
export { findMisspellings, type Misspelling } from './words/spelling.ts';
