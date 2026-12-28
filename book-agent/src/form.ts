/** What a settings form needs. Draws nothing, so it loads without the fonts and the PDF code. */
export {
  coverTextSchema, crosswordSettingsSchema, MAX_TEXT_LENGTHS, mazeSettingsSchema, printSettingsSchema, PUZZLES_PER_PAGE, puzzleCluesSchema, puzzleWordsSchema, sudokuSettingsSchema,
  titleTextSchema, wordSearchSettingsSchema,
  type CoverText, type CrosswordSettings, type MazeSettings, type PrintSettings, type PuzzleClues, type PuzzleWords, type SudokuSettings, type TitleText,
  type WordSearchSettings,
} from './book.ts';
export { interiorPageCount } from './pdf/layout.ts';
export { findSizeProblem, isLargePrint } from './pdf/sizes.ts';
export { COVER_PALETTES, type PaletteName } from './pdf/palettes.ts';
export { DIFFICULTIES, DIFFICULTY_TEXT, type Difficulty, type PuzzleKind } from './puzzles/difficulty.ts';
export { SHAPES, wordsThatFit, type Shape } from './puzzles/shapes.ts';
export type { CrosswordEntry } from './puzzles/crossword.ts';
export { answerRules, MAX_CLUE_LENGTH, selectClues } from './words/clues.ts';
export { selectWords, wordRules, type ExistingWords, type Rejection, type WordRules } from './words/check.ts';
