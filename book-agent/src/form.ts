/** What a settings form needs. Draws nothing, so it loads without the fonts and the PDF code. */
export {
  coverTextSchema, mazeSettingsSchema, printSettingsSchema, puzzleWordsSchema, sudokuSettingsSchema, titleTextSchema,
  wordSearchSettingsSchema,
  type CoverText, type MazeSettings, type PrintSettings, type PuzzleWords, type SudokuSettings, type TitleText,
  type WordSearchSettings,
} from './book.ts';
export { interiorPageCount } from './pdf/layout.ts';
export { DIFFICULTIES, DIFFICULTY_TEXT, type Difficulty, type PuzzleKind } from './puzzles/difficulty.ts';
export { selectWords, wordRules, type ExistingWords, type Rejection, type WordRules } from './words/check.ts';
