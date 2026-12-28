import type { PDFDocument, PDFPage } from '@cantoo/pdf-lib';
import type { TitleText, PrintSettings } from '../book.ts';
import { MIN_OUTSIDE_MARGIN, minInsideMargin, printedPageCount, TRIM_SIZES, type Size } from '../kdp/rules.ts';
import { forPuzzle } from '../puzzles/error.ts';
import type { WordSearch } from '../puzzles/word-search.ts';
import {
  addPage, BLACK, createDocument, drawCapsule, drawCentered, drawParagraph, fitTextSize, GRAY, inches,
  type Box, type Fonts,
} from './canvas.ts';

export type TitledPuzzle = { title: string; puzzle: WordSearch };

/** Wider than KDP's minimum, so nothing looks cramped or gets lost in the spine. */
const EXTRA_MARGIN = 0.25;
const FRONT_PAGES = 2;
const SOLUTIONS_PER_PAGE = 4;
const PAGE_NUMBER_SPACE = 24;
const LETTER_SIZE_IN_CELL = 0.68;
const WORD_COLUMNS = 3;
const MAX_WORD_SIZE = 16;
const MIN_WORD_SIZE = 9;
const WORD_LINE_HEIGHT = 1.5;
const HEADING_HEIGHT = 44;
const GAP_BELOW_GRID = 20;
/** KDP lets a book be marked as large print from 16 pt. */
const LARGE_PRINT_SIZE = 16;

type Margins = { trim: Size; insideMargin: number; outsideMargin: number };
type Layout = Margins & { document: PDFDocument; fonts: Fonts; largePrint: boolean };

/** Title page, how-to page, one page per puzzle, then the solutions. */
export async function drawInterior(
  settings: PrintSettings,
  plan: TitleText,
  puzzles: readonly TitledPuzzle[],
): Promise<Uint8Array> {
  const { document, fonts } = await createDocument();
  const pageCount = interiorPageCount(puzzles.length);
  const layout: Layout = { document, fonts, ...pageMargins(settings), largePrint: isLargePrint(settings) };

  drawTitlePage(layout, settings, plan);
  drawHowToPage(layout, settings);
  puzzles.forEach((entry, index) => forPuzzle(index, () => drawPuzzlePage(layout, entry, index + 1)));
  for (let first = 0; first < puzzles.length; first += SOLUTIONS_PER_PAGE) {
    drawSolutionsPage(layout, puzzles.slice(first, first + SOLUTIONS_PER_PAGE), first + 1);
  }
  if (document.getPageCount() < pageCount) addPage(document, layout.trim);
  return document.save();
}

export function interiorPageCount(puzzles: number): number {
  return printedPageCount(FRONT_PAGES + puzzles + Math.ceil(puzzles / SOLUTIONS_PER_PAGE));
}

/** Whether both the grid letters and the word lists are at least 16 pt. */
export function isLargePrint(settings: PrintSettings): boolean {
  const { width, height } = printArea(pageMargins(settings));
  const rowCount = Math.ceil(settings.wordsPerPuzzle / WORD_COLUMNS);
  const side = gridSide({ width, height: height - PAGE_NUMBER_SPACE }, rowCount, LARGE_PRINT_SIZE);
  return (side / settings.gridSize) * LETTER_SIZE_IN_CELL >= LARGE_PRINT_SIZE;
}

function pageMargins(settings: PrintSettings): Margins {
  return {
    trim: TRIM_SIZES[settings.trim],
    insideMargin: inches(minInsideMargin(interiorPageCount(settings.puzzles)) + EXTRA_MARGIN),
    outsideMargin: inches(MIN_OUTSIDE_MARGIN + EXTRA_MARGIN),
  };
}

function printArea({ trim, insideMargin, outsideMargin }: Margins): Size {
  return {
    width: inches(trim.width) - insideMargin - outsideMargin,
    height: inches(trim.height) - outsideMargin * 2,
  };
}

function gridSide(area: Size, wordRows: number, wordSize: number): number {
  const wordListHeight = wordRows * wordSize * WORD_LINE_HEIGHT;
  return Math.min(area.width, area.height - HEADING_HEIGHT - wordListHeight - GAP_BELOW_GRID);
}

function startPage(layout: Layout): { page: PDFPage; area: Box } {
  const { document, trim, insideMargin, outsideMargin } = layout;
  const page = addPage(document, trim);
  const isRightHandPage = document.getPageCount() % 2 === 1;
  const x = isRightHandPage ? insideMargin : outsideMargin;
  return { page, area: { x, y: outsideMargin, ...printArea(layout) } };
}

function startNumberedPage(layout: Layout): { page: PDFPage; area: Box } {
  const { page, area } = startPage(layout);
  drawCentered(page, String(layout.document.getPageCount()), area.x + area.width / 2, area.y, {
    font: layout.fonts.regular,
    size: 11,
  });
  return { page, area: { ...area, y: area.y + PAGE_NUMBER_SPACE, height: area.height - PAGE_NUMBER_SPACE } };
}

function drawTitlePage(layout: Layout, settings: PrintSettings, plan: TitleText): void {
  const { page, area } = startPage(layout);
  const { bold, regular } = layout.fonts;
  const titleBox = { ...area, y: area.y + area.height * 0.5, height: area.height * 0.3 };
  const titleSize = fitTextSize(plan.title, bold, titleBox, 44, 20);
  const titleBottom = drawParagraph(page, plan.title, titleBox, { font: bold, size: titleSize });
  const subtitleBox = { ...area, y: titleBottom - 130, height: 110 };
  drawParagraph(page, plan.subtitle, subtitleBox, { font: regular, size: 18 });
  drawCentered(page, settings.author, area.x + area.width / 2, area.y + 40, { font: regular, size: 16 });
}

function drawHowToPage(layout: Layout, { difficulty }: PrintSettings): void {
  const { page, area } = startPage(layout);
  const { bold, regular } = layout.fonts;
  const directions = {
    easy: 'Words run across and down.',
    medium: 'Words run across, down and diagonally.',
    hard: 'Words run in every direction, including backwards.',
  }[difficulty];
  const paragraphs = [
    'Find every word from the list in the grid of letters and circle it.',
    directions,
    'Words can cross and share letters. Spaces, hyphens and accents are left out of the grid.',
    'The solutions are at the back of the book.',
  ];
  drawCentered(page, 'How to play', area.x + area.width / 2, area.y + area.height * 0.75, { font: bold, size: 28 });
  let top = area.y + area.height * 0.7;
  for (const paragraph of paragraphs) {
    top = drawParagraph(page, paragraph, { ...area, height: top - area.y }, { font: regular, size: 17 }) - 14;
  }
}

function drawPuzzlePage(layout: Layout, { title, puzzle }: TitledPuzzle, number: number): void {
  const { page, area } = startNumberedPage(layout);
  const { bold, regular } = layout.fonts;
  const top = area.y + area.height;
  const heading = `${number}. ${title}`;
  const headingSize = fitTextSize(heading, bold, { ...area, height: 34 }, 24, 14);
  drawCentered(page, heading, area.x + area.width / 2, top - 24, { font: bold, size: headingSize });

  const words = puzzle.placements.map(({ word }) => word);
  const rowCount = Math.ceil(words.length / WORD_COLUMNS);
  const columnWidth = area.width / WORD_COLUMNS;
  const wordSize = fitWordSize(words, columnWidth - 8, layout);
  const rowHeight = wordSize * WORD_LINE_HEIGHT;

  const side = gridSide(area, rowCount, wordSize);
  const grid = { x: area.x + (area.width - side) / 2, y: top - HEADING_HEIGHT - side, width: side, height: side };
  drawGrid(page, puzzle, grid, layout.fonts);
  page.drawRectangle({ ...grid, borderColor: BLACK, borderWidth: 1.5 });

  words.forEach((word, index) => {
    const column = index % WORD_COLUMNS;
    const row = Math.floor(index / WORD_COLUMNS);
    const x = area.x + columnWidth * (column + 0.5);
    drawCentered(page, word, x, grid.y - GAP_BELOW_GRID * 0.7 - rowHeight * (row + 0.7), { font: regular, size: wordSize });
  });
}

function drawSolutionsPage(layout: Layout, puzzles: readonly TitledPuzzle[], firstNumber: number): void {
  const { page, area } = startNumberedPage(layout);
  const { bold } = layout.fonts;
  drawCentered(page, 'Solutions', area.x + area.width / 2, area.y + area.height - 20, { font: bold, size: 20 });

  const cell = { width: area.width / 2, height: (area.height - 36) / 2 };
  const side = Math.min(cell.width - 16, cell.height - 34);
  puzzles.forEach(({ title, puzzle }, index) => {
    const centerX = area.x + cell.width * ((index % 2) + 0.5);
    const cellTop = area.y + cell.height * (2 - Math.floor(index / 2));
    const heading = `${firstNumber + index}. ${title}`;
    const headingSize = fitTextSize(heading, bold, { ...area, width: side, height: 18 }, 12, 7);
    drawCentered(page, heading, centerX, cellTop - 16, { font: bold, size: headingSize });

    const grid = { x: centerX - side / 2, y: cellTop - 24 - side, width: side, height: side };
    drawGrid(page, puzzle, grid, layout.fonts, answerCells(puzzle));
    drawAnswerOutlines(page, puzzle, grid);
    page.drawRectangle({ ...grid, borderColor: BLACK, borderWidth: 1 });
  });
}

/** Letters outside `highlighted` are printed in gray, so the answers stand out. */
function drawGrid(
  page: PDFPage, { rows }: WordSearch, box: Box, { bold }: Fonts, highlighted?: ReadonlySet<string>,
): void {
  const cell = box.width / rows.length;
  const size = cell * LETTER_SIZE_IN_CELL;
  rows.forEach((letters, row) => {
    [...letters].forEach((letter, column) => {
      const { x, y } = cellCenter(box, cell, row, column);
      const color = !highlighted || highlighted.has(`${row},${column}`) ? BLACK : GRAY;
      drawCentered(page, letter, x, y - size * 0.35, { font: bold, size, color });
    });
  });
}

function drawAnswerOutlines(page: PDFPage, { rows, placements }: WordSearch, box: Box): void {
  const cell = box.width / rows.length;
  for (const { start, end } of placements) {
    drawCapsule(page, cellCenter(box, cell, start.row, start.column), cellCenter(box, cell, end.row, end.column), cell * 0.42);
  }
}

function answerCells({ placements }: WordSearch): Set<string> {
  return new Set(placements.flatMap(({ start, end }) => {
    const steps = Math.max(Math.abs(end.row - start.row), Math.abs(end.column - start.column));
    return Array.from({ length: steps + 1 }, (_, step) => {
      const row = start.row + Math.sign(end.row - start.row) * step;
      const column = start.column + Math.sign(end.column - start.column) * step;
      return `${row},${column}`;
    });
  }));
}

function cellCenter(box: Box, cell: number, row: number, column: number): { x: number; y: number } {
  return { x: box.x + cell * (column + 0.5), y: box.y + box.height - cell * (row + 0.5) };
}

function fitWordSize(words: readonly string[], width: number, { fonts, largePrint }: Layout): number {
  const minSize = largePrint ? LARGE_PRINT_SIZE : MIN_WORD_SIZE;
  for (let size = MAX_WORD_SIZE; size >= minSize; size--) {
    if (words.every((word) => fonts.regular.widthOfTextAtSize(word, size) <= width)) return size;
  }
  throw new Error(`A word in this list is too wide for its column at ${minSize} pt: ${words.join(', ')}`);
}
