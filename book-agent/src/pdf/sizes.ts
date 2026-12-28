/** How large the puzzles come out in print. Draws nothing, so a settings form can use it. */
import type { MazeSettings, PrintSettings, SudokuSettings, WordSearchSettings } from '../book.ts';
import type { Size } from '../kdp/rules.ts';
import { MAZE_SIZES } from '../puzzles/maze.ts';
import { LARGE_PRINT_SIZE, puzzleArea } from './layout.ts';

export const SUDOKU_CELLS = 9;
export const DIGIT_SIZE_IN_CELL = 0.6;
const MIN_DIGIT_SIZE = 10;

export const MAZE_LABEL_SPACE = 24;
/** An eighth of an inch, so that a pencil line fits between the walls. */
const MIN_MAZE_CELL = 9;

export const LETTER_SIZE_IN_CELL = 0.68;
export const WORD_COLUMNS = 3;
export const WORD_LINE_HEIGHT = 1.5;
export const GAP_BELOW_GRID = 20;

/** Why these settings make puzzles that are too small, before any page is drawn. */
export function findSizeProblem(settings: PrintSettings): string | undefined {
  const advice = 'Put fewer puzzles on a page or choose a larger page size.';
  if (settings.kind === 'sudoku' && digitSize(settings) < MIN_DIGIT_SIZE) {
    return `The digits would be ${digitSize(settings).toFixed(1)} pt, and less than ${MIN_DIGIT_SIZE} pt is hard to read. ${advice}`;
  }
  if (settings.kind === 'maze' && mazeCellSize(settings) < MIN_MAZE_CELL) {
    return `The paths would be too narrow for a pencil. ${advice} An easier maze also has wider paths.`;
  }
  if ('largePrint' in settings && settings.largePrint && !isLargePrint(settings)) {
    return settings.kind === 'sudoku'
      ? `Large print needs digits of 16 pt, and these would be ${digitSize(settings).toFixed(1)} pt. ${advice}`
      : 'Large print needs letters and words of 16 pt. Use a smaller grid, fewer words or a larger page size.';
  }
  return undefined;
}

/** Whether KDP lets the book be marked as large print. A maze has no text to read. */
export function isLargePrint(settings: PrintSettings): boolean {
  switch (settings.kind) {
    case 'word-search': return hasLargeLetters(settings);
    case 'sudoku': return digitSize(settings) >= LARGE_PRINT_SIZE;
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

/** Whether both the grid letters and the word lists are at least 16 pt. */
export function hasLargeLetters(settings: WordSearchSettings): boolean {
  const side = gridSide(puzzleArea(settings), settings.wordsPerPuzzle, LARGE_PRINT_SIZE);
  return (side / settings.gridSize) * LETTER_SIZE_IN_CELL >= LARGE_PRINT_SIZE;
}

/** The largest grid that leaves room for the word list. */
export function gridSide({ width, height }: Size, words: number, wordSize: number): number {
  const wordListHeight = Math.ceil(words / WORD_COLUMNS) * wordSize * WORD_LINE_HEIGHT;
  return Math.min(width, height - wordListHeight - GAP_BELOW_GRID);
}
