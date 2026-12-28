/** What the web app may use. Everything here runs in Node and in a browser worker. */
export {
  coverTextSchema, printSettingsSchema, puzzleWordsSchema, titleTextSchema,
  type CoverText, type PrintSettings, type PuzzleWords, type TitleText,
} from './book.ts';
export * from './kdp/rules.ts';
export { makeCover, makeInterior, type PrintFile } from './make-files.ts';
export { interiorPageCount, isLargePrint } from './pdf/interior.ts';
export type { Check } from './preflight/check.ts';
export { PuzzleError } from './puzzles/error.ts';
export { createWordSearch, type Cell, type Difficulty, type Placement, type WordSearch } from './puzzles/word-search.ts';
export { selectWords, wordRules, type ExistingWords, type Rejection, type WordRules } from './words/check.ts';
