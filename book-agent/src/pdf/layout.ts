import type { PrintSettings } from '../book.ts';
import { inches, MIN_OUTSIDE_MARGIN, minInsideMargin, printedPageCount, TRIM_SIZES, type Size, type TrimName } from '../kdp/rules.ts';

/** Wider than KDP's minimum, so nothing looks cramped or gets lost in the spine. */
const EXTRA_MARGIN = 0.25;
const FRONT_PAGES = 2;
const COLORING_FRONT_PAGES = 4;
export const SOLUTIONS_PER_PAGE = 4;
export const PAGE_NUMBER_SPACE = 24;
export const HEADING_HEIGHT = 44;
/** KDP lets a book be marked as large print from 16 pt. */
export const LARGE_PRINT_SIZE = 16;

/** The trim size in inches, the margins in points. */
export type Margins = { trim: Size; insideMargin: number; outsideMargin: number };

export function interiorPageCount(puzzles: number): number {
  return printedPageCount(FRONT_PAGES + puzzles + Math.ceil(puzzles / SOLUTIONS_PER_PAGE));
}

/** Every drawing has an empty page behind it. */
export function coloringPageCount(drawings: number): number {
  return COLORING_FRONT_PAGES + drawings * 2;
}

export function bookPageCount(book: { kind: 'coloring'; drawings: number } | { kind: PrintSettings['kind']; puzzles: number }): number {
  return 'drawings' in book ? coloringPageCount(book.drawings) : interiorPageCount(book.puzzles);
}

export function pageMargins(trim: TrimName, pageCount: number): Margins {
  return {
    trim: TRIM_SIZES[trim],
    insideMargin: inches(minInsideMargin(pageCount) + EXTRA_MARGIN),
    outsideMargin: inches(MIN_OUTSIDE_MARGIN + EXTRA_MARGIN),
  };
}

export function printArea({ trim, insideMargin, outsideMargin }: Margins): Size {
  return {
    width: inches(trim.width) - insideMargin - outsideMargin,
    height: inches(trim.height) - outsideMargin * 2,
  };
}

/** What is left of a page for the puzzle, without its page number and heading. */
export function puzzleArea({ trim, puzzles }: Pick<PrintSettings, 'trim' | 'puzzles'>): Size {
  const { width, height } = printArea(pageMargins(trim, interiorPageCount(puzzles)));
  return { width, height: height - PAGE_NUMBER_SPACE - HEADING_HEIGHT };
}
