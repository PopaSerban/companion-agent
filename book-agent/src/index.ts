/** What the web app may use. Everything here runs in Node and in a browser worker. */
export * from './form.ts';
export * from './kdp/rules.ts';
export { makeCover, makeInterior, makePreview, type OnProgress, type PrintFile, type PuzzleContent } from './make-files.ts';
export type { CleanDrawing, DrawingSource, LineArt } from './pdf/line-art.ts';
export type { CoverDesign } from './pdf/cover.ts';
export type { Check, InteriorFormat } from './preflight/check.ts';
export { checkInteriorPdf } from './preflight/check-interior-pdf.ts';
export { PuzzleError } from './puzzles/error.ts';
export { createConnectDots, findConnectDotsProblems, type ConnectDots } from './puzzles/connect-dots.ts';
export { createCrossword, findCrosswordProblems, type Crossword, type PlacedEntry } from './puzzles/crossword.ts';
export { createCryptogram, findCryptogramProblems, type Cryptogram } from './puzzles/cryptogram.ts';
export { createMaze, MAZE_SIZES, type Maze } from './puzzles/maze.ts';
export { createSudoku, type Sudoku } from './puzzles/sudoku.ts';
export { createHangman, findHangmanProblems } from './puzzles/hangman.ts';
export { createMissingVowels, findMissingVowelProblems } from './puzzles/missing-vowels.ts';
export { createWordScramble, findScrambleProblems } from './puzzles/word-scramble.ts';
export type { WordTask } from './puzzles/word-task.ts';
export { createNumberSearch, createWordSearch, findGridProblems, type Cell, type Placement, type WordSearch } from './puzzles/word-search.ts';
