/** What the web app may use. Everything here runs in Node and in a browser worker. */
export {
  coverTextSchema, mazeSettingsSchema, printSettingsSchema, puzzleWordsSchema, sudokuSettingsSchema, titleTextSchema,
  wordSearchSettingsSchema,
  type CoverText, type MazeSettings, type PrintSettings, type PuzzleWords, type SudokuSettings, type TitleText,
  type WordSearchSettings,
} from './book.ts';
export * from './kdp/rules.ts';
export { makeCover, makeInterior, makePreview, type OnProgress, type PrintFile } from './make-files.ts';
export { isLargePrint } from './pdf/interior.ts';
export { interiorPageCount } from './pdf/layout.ts';
export type { Check } from './preflight/check.ts';
export { PuzzleError } from './puzzles/error.ts';
export { DIFFICULTIES, DIFFICULTY_TEXT, type Difficulty, type PuzzleKind } from './puzzles/difficulty.ts';
export { createMaze, MAZE_SIZES, type Maze } from './puzzles/maze.ts';
export { createSudoku, type Sudoku } from './puzzles/sudoku.ts';
export { createWordSearch, type Cell, type Placement, type WordSearch } from './puzzles/word-search.ts';
export { selectWords, wordRules, type ExistingWords, type Rejection, type WordRules } from './words/check.ts';
