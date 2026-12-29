/** What a settings form needs. Draws nothing, so it loads without the fonts and the PDF code. */
export {
  numberSearchSettingsSchema, wordScrambleSettingsSchema, missingVowelsSettingsSchema, hangmanSettingsSchema, connectDotsSettingsSchema, coverTextSchema, crosswordSettingsSchema, MAX_TEXT_LENGTHS, coverStyleSchema, cryptogramSettingsSchema, DETAILS, facingDrawingsSchema, LOOKS, mazeSettingsSchema, printSettingsSchema, PUZZLES_PER_PAGE, puzzleCluesSchema, puzzleTextSchema, puzzleWordsSchema, sudokuSettingsSchema,
  titleTextSchema, wordSearchSettingsSchema,
  type NumberSearchSettings, type WordScrambleSettings, type MissingVowelsSettings, type HangmanSettings, type ConnectDotsSettings, type CoverText, type CrosswordSettings, type CoverStyle, type CryptogramSettings, type FacingDrawings, type Look, type MazeSettings, type PrintSettings, type PuzzleClues, type PuzzleText, type PuzzleWords, type SudokuSettings, type TitleText,
  type WordSearchSettings,
} from './book.ts';
export { bookPageCount, facingDrawingCount, interiorPageCount } from './pdf/layout.ts';
export { findSizeProblem, isLargePrint } from './pdf/sizes.ts';
export { DEFAULT_READY_PAGES, readyPagesSchema, type ReadyPages } from './ready-pages.ts';
export {
  DEFAULT_STYLE, HEADING_FONTS, LETTER_SIZES, LETTER_WEIGHTS, SOLUTIONS_PER_PAGE, styleSchema, type BookStyle, type HeadingFont,
} from './style.ts';
export { COVER_PALETTES, type PaletteName } from './pdf/palettes.ts';
export { DIFFICULTIES, DIFFICULTY_TEXT, type Difficulty, type PuzzleKind } from './puzzles/difficulty.ts';
export { DOT_PICTURES } from './puzzles/dot-levels.ts';
export { SHAPES, wordsThatFit, type Shape } from './puzzles/shapes.ts';
export type { CrosswordEntry } from './puzzles/crossword.ts';
export { answerRules, MAX_CLUE_LENGTH, selectClues } from './words/clues.ts';
export { findTextProblem, MAX_TEXT_LENGTH, MIN_TEXT_LETTERS, selectTexts } from './words/texts.ts';
export { numberRules, selectNumbers } from './words/numbers.ts';
export { selectWords, wordRules, type ExistingWords, type Rejection, type WordRules } from './words/check.ts';
