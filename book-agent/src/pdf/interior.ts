import type { PDFPage } from '@cantoo/pdf-lib';
import type { PrintSettings, TitleText } from '../book.ts';
import { forPuzzle } from '../puzzles/error.ts';
import { addPage, createDocument, drawCentered, drawParagraph, fitTextSize, type Box } from './canvas.ts';
import {
  bookPageCount, headingHeight, interiorPageCount, LARGE_PRINT_SIZE, PAGE_NUMBER_SPACE, pageMargins, puzzleSlots, SOLUTIONS_PER_PAGE,
} from './layout.ts';
import { drawTitlePage, startPage, type Layout } from './pages.ts';
import type { PuzzlePages } from './puzzles/pages.ts';
import { MIN_MAZE_CELL, mazeCellSize } from './puzzles/maze.ts';
import { digitSize, MIN_DIGIT_SIZE } from './puzzles/sudoku.ts';
import { hasLargeLetters } from './puzzles/word-search.ts';

/** Title page, how-to page, the puzzles, then the solutions. */
export async function drawInterior(settings: PrintSettings, text: TitleText, pages: PuzzlePages): Promise<Uint8Array> {
  const problem = findSizeProblem(settings);
  if (problem) throw new Error(problem);
  const { document, fonts } = await createDocument();
  const layout: Layout = { document, fonts, ...pageMargins(settings.trim, bookPageCount(settings)) };
  const { headings } = pages;
  const perPage = 'puzzlesPerPage' in settings ? settings.puzzlesPerPage ?? 1 : 1;

  drawTitlePage(layout, settings, text);
  drawHowToPage(layout, pages.howToPlay);
  for (let first = 0; first < headings.length; first += perPage) drawPuzzlePage(layout, pages, first, perPage);
  for (let first = 0; first < headings.length; first += SOLUTIONS_PER_PAGE) {
    drawSolutionsPage(layout, headings.slice(first, first + SOLUTIONS_PER_PAGE), pages, first);
  }
  if (document.getPageCount() < interiorPageCount(headings.length, perPage)) addPage(document, layout.trim);
  return document.save();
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

function startNumberedPage(layout: Layout): { page: PDFPage; area: Box } {
  const { page, area } = startPage(layout);
  drawCentered(page, String(layout.document.getPageCount()), area.x + area.width / 2, area.y, {
    font: layout.fonts.regular,
    size: 11,
  });
  return { page, area: { ...area, y: area.y + PAGE_NUMBER_SPACE, height: area.height - PAGE_NUMBER_SPACE } };
}

function drawHowToPage(layout: Layout, paragraphs: readonly string[]): void {
  const { page, area } = startPage(layout);
  const { bold, regular } = layout.fonts;
  drawCentered(page, 'How to play', area.x + area.width / 2, area.y + area.height * 0.75, { font: bold, size: 28 });
  let top = area.y + area.height * 0.7;
  for (const paragraph of [...paragraphs, 'The solutions are at the back of the book.']) {
    top = drawParagraph(page, paragraph, { ...area, height: top - area.y }, { font: regular, size: 17 }) - 14;
  }
}

function drawPuzzlePage(layout: Layout, pages: PuzzlePages, first: number, perPage: number): void {
  const { page, area } = startNumberedPage(layout);
  const { bold } = layout.fonts;
  const [largest, smallest] = perPage === 1 ? [24, 14] : [16, 16];
  const headings = pages.headings.slice(first, first + perPage);
  headings.forEach((heading, position) => forPuzzle(first + position, () => {
    const slot = puzzleSlots(area, perPage)[position]!;
    const size = fitTextSize(heading, bold, { ...slot, height: 34 }, largest, smallest);
    drawCentered(page, heading, slot.x + slot.width / 2, slot.y + slot.height - largest, { font: bold, size });
    pages.drawPuzzle(page, { ...slot, height: slot.height - headingHeight(perPage) }, layout.fonts, first + position);
  }));
}

function drawSolutionsPage(layout: Layout, headings: readonly string[], pages: PuzzlePages, first: number): void {
  const { page, area } = startNumberedPage(layout);
  const { bold } = layout.fonts;
  drawCentered(page, 'Solutions', area.x + area.width / 2, area.y + area.height - 20, { font: bold, size: 20 });

  const cell = { width: area.width / 2, height: (area.height - 36) / 2 };
  const side = Math.min(cell.width - 16, cell.height - 34);
  headings.forEach((heading, position) => {
    const centerX = area.x + cell.width * ((position % 2) + 0.5);
    const cellTop = area.y + cell.height * (2 - Math.floor(position / 2));
    const size = fitTextSize(heading, bold, { ...area, width: side, height: 18 }, 12, 7);
    drawCentered(page, heading, centerX, cellTop - 16, { font: bold, size });
    const square = { x: centerX - side / 2, y: cellTop - 24 - side, width: side, height: side };
    pages.drawSolution(page, square, layout.fonts, first + position);
  });
}
