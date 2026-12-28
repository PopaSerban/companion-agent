import type { PrintSettings } from '../book.ts';
import type { Box } from './canvas.ts';
import { inches, MIN_OUTSIDE_MARGIN, minInsideMargin, printedPageCount, TRIM_SIZES, type Size, type TrimName } from '../kdp/rules.ts';

/** Wider than KDP's minimum, so nothing looks cramped or gets lost in the spine. */
const EXTRA_MARGIN = 0.25;
const FRONT_PAGES = 2;
const COLORING_FRONT_PAGES = 4;
export const SOLUTIONS_PER_PAGE = 4;
export const PAGE_NUMBER_SPACE = 24;
const HEADING_HEIGHT = 44;
const SOLUTIONS_HEADING_HEIGHT = 36;
const SMALL_HEADING_HEIGHT = 28;
const GAP_BETWEEN_PUZZLES = 24;
/** KDP lets a book be marked as large print from 16 pt. */
export const LARGE_PRINT_SIZE = 16;

/** The trim size in inches, the margins in points. */
export type Margins = { trim: Size; insideMargin: number; outsideMargin: number };

export function interiorPageCount(puzzles: number, perPage = 1): number {
  return printedPageCount(FRONT_PAGES + Math.ceil(puzzles / perPage) + Math.ceil(puzzles / SOLUTIONS_PER_PAGE));
}

/** Every drawing has an empty page behind it. */
export function coloringPageCount(drawings: number): number {
  return COLORING_FRONT_PAGES + drawings * 2;
}

type PuzzleCount = { puzzles: number; puzzlesPerPage?: number | undefined };

export function bookPageCount(book: { drawings: number } | PuzzleCount): number {
  return 'drawings' in book ? coloringPageCount(book.drawings) : interiorPageCount(book.puzzles, book.puzzlesPerPage);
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

/** What is left of a page for one puzzle, without the page number and its heading. */
export function puzzleArea(settings: Pick<PrintSettings, 'trim'> & PuzzleCount): Size {
  const { width, height } = printArea(pageMargins(settings.trim, bookPageCount(settings)));
  const [slot] = puzzleSlots({ x: 0, y: 0, width, height: height - PAGE_NUMBER_SPACE }, settings.puzzlesPerPage);
  return { width: slot!.width, height: slot!.height - headingHeight(settings.puzzlesPerPage) };
}

/** The four solutions of a page, two by two below its heading. */
export function solutionLayout({ width, height }: Size): { cell: Size; side: number } {
  const cell = { width: width / 2, height: (height - SOLUTIONS_HEADING_HEIGHT) / 2 };
  return { cell, side: Math.min(cell.width - 16, cell.height - 34) };
}

/** Where the puzzles of one page go, in reading order: one below the other, or two by two. */
export function puzzleSlots(area: Box, perPage = 1): Box[] {
  const columns = perPage === 4 ? 2 : 1;
  const rows = perPage / columns;
  const width = (area.width - GAP_BETWEEN_PUZZLES * (columns - 1)) / columns;
  const height = (area.height - GAP_BETWEEN_PUZZLES * (rows - 1)) / rows;
  return Array.from({ length: perPage }, (_, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    return {
      x: area.x + (width + GAP_BETWEEN_PUZZLES) * column,
      y: area.y + (height + GAP_BETWEEN_PUZZLES) * (rows - 1 - row),
      width, height,
    };
  });
}

export function headingHeight(perPage = 1): number {
  return perPage === 1 ? HEADING_HEIGHT : SMALL_HEADING_HEIGHT;
}
