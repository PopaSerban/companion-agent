import type { PrintSettings } from '../book.ts';
import { MIN_OUTSIDE_MARGIN, minInsideMargin, printedPageCount, TRIM_SIZES, type Size } from '../kdp/rules.ts';
import { inches } from './canvas.ts';

/** Wider than KDP's minimum, so nothing looks cramped or gets lost in the spine. */
const EXTRA_MARGIN = 0.25;
const FRONT_PAGES = 2;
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

export function pageMargins({ trim, puzzles }: Pick<PrintSettings, 'trim' | 'puzzles'>): Margins {
  return {
    trim: TRIM_SIZES[trim],
    insideMargin: inches(minInsideMargin(interiorPageCount(puzzles)) + EXTRA_MARGIN),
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
export function puzzleArea(settings: Pick<PrintSettings, 'trim' | 'puzzles'>): Size {
  const { width, height } = printArea(pageMargins(settings));
  return { width, height: height - PAGE_NUMBER_SPACE - HEADING_HEIGHT };
}
