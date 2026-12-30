/** How large the puzzles come out in print. Draws nothing, so a settings form can use it. */
import {
  MIN_WORDS, type ConnectDotsSettings, type CryptogramSettings, type MazeSettings, type PrintSettings, type NumberSearchSettings, type SudokuSettings,
  type HangmanSettings, type MissingVowelsSettings, type WordScrambleSettings, type WordSearchSettings,
} from '../book.ts';
import { styleOf } from '../style.ts';
import { MIN_FONT_POINTS, type Size } from '../kdp/rules.ts';
import { MAX_TEXT_LENGTH } from '../words/texts.ts';
import { DOT_LEVELS, DOT_PICTURES, DOT_UNITS } from '../puzzles/dot-levels.ts';
import { MAZE_SIZES } from '../puzzles/maze.ts';
import { wordsThatFit } from '../puzzles/shapes.ts';
import { bookPageCount, facingDrawingCount, LARGE_PRINT_SIZE, PAGE_NUMBER_SPACE, pageMargins, printArea, puzzleArea, solutionLayout } from './layout.ts';

export const SUDOKU_CELLS = 9;
export const DIGIT_SIZE_IN_CELL = 0.6;
const MIN_DIGIT_SIZE = 10;
/** Each drawing is paid for, and planned in one go with the others. */
const MAX_FACING_DRAWINGS = 100;

const MIN_DOT_NUMBER_SIZE = 9;

export const MAZE_LABEL_SPACE = 24;
/** An eighth of an inch, so that a pencil line fits between the walls. */
const MIN_MAZE_CELL = 9;

const LETTER_SIZE_IN_CELL = { normal: 0.68, large: 0.8, largeInOutline: 0.73 };
export const WORD_COLUMNS = 3;
export const WORD_LINE_HEIGHT = 1.5;
export const GAP_BELOW_GRID = 20;

/** A coded letter takes a square cell, and a line of them also has room to write above it. */
export const LETTER_SIZE_IN_CODE = 0.75;
export const CODED_LINE_HEIGHT = 2.3;
export const KEY_TABLE_HEIGHT = 110;
const MAX_CODE_CELL = 26;
const MIN_CODE_CELL = 14;
/** Words are never split, so lines are not full. */
const FILLED_PART_OF_LINE = 0.8;

/** Letters of a list each take a cell of this part of their size. */
export const LETTER_SIZE_IN_LIST = 0.8;
const MIN_LIST_LETTER = 10;
const MAX_LIST_CELL = 26;
/** For an entry of 14 letters with up to three spaces, and its number. */
export const LIST_CELLS = 19;
export const LIST_NUMBER_CELLS = 2;
export const ONE_COLUMN_WORDS = 12;
/** The alphabet below a hangman word stands in two rows. */
export const ALPHABET_COLUMNS = 13;

type GridSettings = WordSearchSettings | NumberSearchSettings;
type ListSettings = WordScrambleSettings | MissingVowelsSettings;

function hasGrid(settings: PrintSettings): settings is GridSettings {
  return settings.kind === 'word-search' || settings.kind === 'number-search';
}

function isList(settings: PrintSettings): settings is ListSettings {
  return settings.kind === 'word-scramble' || settings.kind === 'missing-vowels';
}

function signsOf({ kind }: GridSettings): string {
  return kind === 'number-search' ? 'digits' : 'letters';
}

/** Why these settings make puzzles that are too small or too full, before any page is drawn. */
export function findSizeProblem(settings: PrintSettings): string | undefined {
  if (facingDrawingCount(settings) > MAX_FACING_DRAWINGS) {
    return `A book can have ${MAX_FACING_DRAWINGS} drawings beside its puzzles. Use fewer pages of puzzles.`;
  }
  const advice = 'Put fewer puzzles on a page or choose a larger page size.';
  if (settings.kind === 'sudoku' && digitSize(settings) < MIN_DIGIT_SIZE) {
    return `The digits would be ${digitSize(settings).toFixed(1)} pt, and less than ${MIN_DIGIT_SIZE} pt is hard to read. ${advice}`;
  }
  if (settings.kind === 'maze' && mazeCellSize(settings) < MIN_MAZE_CELL) {
    return `The paths would be too narrow for a pencil. ${advice} An easier maze also has wider paths.`;
  }
  if (settings.kind === 'cryptogram' && !codedLayout(settings)) {
    return `There would be too little room to write. ${advice}`;
  }
  if (settings.kind === 'connect-dots') {
    const pictures = DOT_PICTURES[settings.difficulty];
    if (settings.puzzles > pictures) return `There are ${pictures} animals for this difficulty, and none comes twice. Use fewer puzzles.`;
    if (dotNumberSize(settings) < MIN_DOT_NUMBER_SIZE) {
      return `The numbers would be ${dotNumberSize(settings).toFixed(1)} pt, and less than ${MIN_DOT_NUMBER_SIZE} pt is hard to read. Choose a larger page size or fewer dots.`;
    }
  }
  if (settings.kind === 'hangman' && hangmanLayout(settings, puzzleArea(settings)).cell * LETTER_SIZE_IN_LIST < MIN_LIST_LETTER) {
    return 'The letters would be too small. Use fewer words on a page or a larger page size.';
  }
  if (isList(settings) && listLayout(settings, puzzleArea(settings)).cell * LETTER_SIZE_IN_LIST < MIN_LIST_LETTER) {
    return `The letters would be too small. Use ${ONE_COLUMN_WORDS} words or fewer, or a larger page size.`;
  }
  if (hasGrid(settings) && settings.gridSize > largestGrid(settings)) {
    return `With more than ${largestGrid(settings)} ${signsOf(settings)} per side, the solutions would be too small for KDP. Use a smaller grid or a larger page size.`;
  }
  if (hasGrid(settings) && settings.shape && settings.wordsPerPuzzle > wordsThatFit(settings.shape, settings.gridSize)) {
    const room = wordsThatFit(settings.shape, settings.gridSize);
    const size = `A ${settings.shape} of ${settings.gridSize} by ${settings.gridSize} ${signsOf(settings)}`;
    return room < MIN_WORDS
      ? `${size} is too small for a puzzle. Use a larger grid.`
      : `${size} has room for ${room} ${settings.kind === 'number-search' ? 'numbers' : 'words'}. Use fewer or a larger grid.`;
  }
  if ('largePrint' in settings && settings.largePrint && !isLargePrint(settings)) {
    if (settings.kind === 'connect-dots') return 'Large print needs numbers of 16 pt. Choose a larger page size or an easier level.';
    if (settings.kind === 'cryptogram') return `Large print needs letters of 16 pt. ${advice}`;
    if (settings.kind === 'hangman') return 'Large print needs letters of 16 pt. Use fewer words on a page or a larger page size.';
    if (isList(settings)) return `Large print needs letters of 16 pt. Use ${ONE_COLUMN_WORDS} words or fewer, or a larger page size.`;
    return settings.kind === 'sudoku'
      ? `Large print needs digits of 16 pt, and these would be ${digitSize(settings).toFixed(1)} pt. ${advice}`
      : 'Large print needs letters and words of 16 pt. Use a smaller grid, fewer words or a larger page size.';
  }
  return undefined;
}

/** Whether KDP lets the book be marked as large print. A maze has no text to read. */
export function isLargePrint(settings: PrintSettings): boolean {
  switch (settings.kind) {
    case 'word-search':
    case 'number-search': return hasLargeLetters(settings);
    case 'hangman': return hangmanLayout(settings, puzzleArea(settings)).cell * LETTER_SIZE_IN_LIST >= LARGE_PRINT_SIZE;
    case 'word-scramble':
    case 'missing-vowels': return listLayout(settings, puzzleArea(settings)).cell * LETTER_SIZE_IN_LIST >= LARGE_PRINT_SIZE;
    case 'sudoku': return digitSize(settings) >= LARGE_PRINT_SIZE;
    case 'connect-dots': return dotNumberSize(settings) >= LARGE_PRINT_SIZE;
    case 'cryptogram': return (codedLayout(settings)?.cell ?? 0) * LETTER_SIZE_IN_CODE >= LARGE_PRINT_SIZE;
    // Clues and cell numbers are smaller than 16 pt.
    case 'crossword': return false;
    case 'maze': return false;
  }
}

/** In points. */
function digitSize(settings: SudokuSettings): number {
  const { width, height } = puzzleArea(settings);
  return (Math.min(width, height) / SUDOKU_CELLS) * DIGIT_SIZE_IN_CELL;
}

/** In points. */
function mazeCellSize(settings: MazeSettings): number {
  const { width, height } = puzzleArea(settings);
  return Math.min(width, height - MAZE_LABEL_SPACE * 2) / MAZE_SIZES[settings.difficulty];
}

/** In points. The numbers grow with the picture. */
function dotNumberSize(settings: ConnectDotsSettings): number {
  const { width, height } = puzzleArea(settings);
  return (Math.min(width, height) / DOT_UNITS) * DOT_LEVELS[settings.difficulty].numberSize;
}

/** The most letters per side that keep the solutions at the smallest text size KDP accepts. */
function largestGrid(settings: GridSettings): number {
  const { width, height } = printArea(pageMargins(settings.trim, bookPageCount(settings)));
  const { solutionsPerPage, headingSize, wordSize } = styleOf(settings);
  const { side: square, cell } = solutionLayout({ width, height: height - PAGE_NUMBER_SPACE }, solutionsPerPage, headingSize);
  // A solution with a page of its own has the word list below it.
  const side = solutionsPerPage === 1 ? gridSide(cell, settings.wordsPerPuzzle, wordSize) : square;
  return Math.floor((side * letterSizeInCell(settings)) / MIN_FONT_POINTS);
}

/** A list of words in one column, or in two when it is long. The same size for all puzzles of a book. */
export function listLayout({ wordsPerPuzzle }: Pick<ListSettings, 'wordsPerPuzzle'>, { width, height }: Size): { columns: number; rows: number; cell: number } {
  const columns = wordsPerPuzzle > ONE_COLUMN_WORDS ? 2 : 1;
  const rows = Math.ceil(wordsPerPuzzle / columns);
  // A line needs room for the printed letters and for the written ones below.
  return { columns, rows, cell: Math.min(MAX_LIST_CELL, width / columns / LIST_CELLS, height / rows / 2.35) };
}

type HangmanLayout = { cell: number; gallows: number; isStacked: boolean };

/** One game stands below its gallows. Two or four have it on the left. `gallows` is the side of its square. */
export function hangmanLayout({ wordsPerPuzzle }: Pick<HangmanSettings, 'wordsPerPuzzle'>, { width, height }: Size): HangmanLayout {
  const isStacked = wordsPerPuzzle === 1;
  const gallows = isStacked ? Math.min(width * 0.75, height * 0.55) : Math.min(width * 0.3, (height / wordsPerPuzzle) * 0.85);
  const textWidth = isStacked ? width : width - gallows * 1.1;
  const longest = LIST_CELLS - LIST_NUMBER_CELLS;
  return { isStacked, gallows, cell: Math.min(MAX_LIST_CELL, textWidth / longest, isStacked ? (height * 0.4) / 7 : gallows / 5) };
}

type CodedLayout = { cell: number; columns: number; rows: number; hasKeyTable: boolean };

/** The largest letters at which the longest text fits. All puzzles of a book use the same size. */
export function codedLayout(settings: CryptogramSettings): CodedLayout | undefined {
  const { width, height } = puzzleArea(settings);
  const hasKeyTable = settings.puzzlesPerPage !== 2;
  for (let cell = MAX_CODE_CELL; cell >= MIN_CODE_CELL; cell--) {
    const columns = Math.floor(width / cell);
    const rows = Math.floor((height - (hasKeyTable ? KEY_TABLE_HEIGHT : 0)) / (cell * CODED_LINE_HEIGHT));
    if (MAX_TEXT_LENGTH / (columns * FILLED_PART_OF_LINE) <= rows) return { cell, columns, rows, hasKeyTable };
  }
  return undefined;
}

/** Breaks a text between words into lines of at most this many characters. */
export function wrapCoded(text: string, columns: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const current = lines.at(-1);
    if (word.length > columns) throw new Error(`"${word}" is too long for one line.`);
    if (current !== undefined && current.length + 1 + word.length <= columns) lines[lines.length - 1] = `${current} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** Whether both the grid letters and the word lists are at least 16 pt. */
export function hasLargeLetters(settings: GridSettings): boolean {
  const { wordSize } = styleOf(settings);
  const side = gridSide(puzzleArea(settings), settings.wordsPerPuzzle, wordSize);
  return wordSize >= LARGE_PRINT_SIZE && (side / settings.gridSize) * letterSizeInCell(settings) >= LARGE_PRINT_SIZE;
}

export function letterSizeInCell(settings: GridSettings): number {
  const { letterSize, outline } = styleOf(settings);
  // The line around a shape runs close to the letters.
  return LETTER_SIZE_IN_CELL[letterSize === 'large' && settings.shape && outline ? 'largeInOutline' : letterSize];
}

/** The largest grid that leaves room for the word list. */
export function gridSide({ width, height }: Size, words: number, wordSize: number): number {
  const wordListHeight = Math.ceil(words / WORD_COLUMNS) * wordSize * WORD_LINE_HEIGHT;
  return Math.min(width, height - wordListHeight - GAP_BELOW_GRID);
}
