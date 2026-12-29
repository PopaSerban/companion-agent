import type { PrintSettings } from '../book.ts';
import { readyPagesOf, type ReadyPages } from '../ready-pages.ts';
import { DEFAULT_STYLE, styleOf, type BookStyle } from '../style.ts';
import type { Box } from './canvas.ts';
import { inches, MIN_OUTSIDE_MARGIN, minInsideMargin, printedPageCount, TRIM_SIZES, type Size, type TrimName } from '../kdp/rules.ts';

/** Wider than KDP's minimum, so nothing looks cramped or gets lost in the spine. */
const EXTRA_MARGIN = 0.25;
const COLORING_FRONT_PAGES = 4;
export const PAGE_NUMBER_SPACE = 24;
const SPACE_BELOW_HEADING = 20;
const SOLUTIONS_HEADING_HEIGHT = 36;
const SMALL_HEADING_HEIGHT = 28;
const GAP_BETWEEN_PUZZLES = 24;
/** KDP lets a book be marked as large print from 16 pt. */
export const LARGE_PRINT_SIZE = 16;

/** The trim size in inches, the margins in points. */
export type Margins = { trim: Size; insideMargin: number; outsideMargin: number };

/** For a book with the default style and ready pages. */
export function interiorPageCount(puzzles: number, perPage = 1): number {
  return bookPageCount({ puzzles, puzzlesPerPage: perPage });
}

/** Every drawing has an empty page behind it. */
export function coloringPageCount(drawings: number): number {
  return COLORING_FRONT_PAGES + drawings * 2;
}

type PuzzleCount = {
  puzzles: number; puzzlesPerPage?: number | undefined; style?: BookStyle | undefined; readyPages?: ReadyPages | undefined;
};

export function bookPageCount(book: { drawings: number } | PuzzleCount): number {
  if ('drawings' in book) return coloringPageCount(book.drawings);
  const { puzzles, puzzlesPerPage = 1 } = book;
  const { name, howToPlay, thankYou } = readyPagesOf(book);
  const readyPages = [name, howToPlay, thankYou].filter(Boolean).length;
  return printedPageCount(1 + readyPages + Math.ceil(puzzles / puzzlesPerPage) + Math.ceil(puzzles / styleOf(book).solutionsPerPage));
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
  return { width: slot!.width, height: slot!.height - headingHeight(settings.puzzlesPerPage, styleOf(settings).headingSize) };
}

type SolutionLayout = { columns: number; rows: number; cell: Size; side: number };

/** The solutions of a page below its heading: one, two below each other, or two by two. */
export function solutionLayout({ width, height }: Size, perPage: number): SolutionLayout {
  const columns = perPage === 4 ? 2 : 1;
  const rows = perPage / columns;
  const cell = { width: width / columns, height: (height - SOLUTIONS_HEADING_HEIGHT) / rows };
  return { columns, rows, cell, side: Math.min(cell.width - 16, cell.height - 34) };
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

export function headingHeight(perPage = 1, headingSize: number = DEFAULT_STYLE.headingSize): number {
  return perPage === 1 ? headingSize + SPACE_BELOW_HEADING : SMALL_HEADING_HEIGHT;
}
