import type { PDFPage } from '@cantoo/pdf-lib';
import type { PrintSettings, TitleText } from '../book.ts';
import { forPuzzle } from '../puzzles/error.ts';
import { addPage, createDocument, drawCentered, drawParagraph, fitTextSize, type Box } from './canvas.ts';
import { HEADING_HEIGHT, interiorPageCount, PAGE_NUMBER_SPACE, pageMargins, SOLUTIONS_PER_PAGE } from './layout.ts';
import { drawTitlePage, startPage, type Layout } from './pages.ts';
import type { PuzzlePages } from './puzzles/pages.ts';
import { hasLargeDigits } from './puzzles/sudoku.ts';
import { hasLargeLetters } from './puzzles/word-search.ts';

/** Title page, how-to page, one page per puzzle, then the solutions. */
export async function drawInterior(settings: PrintSettings, text: TitleText, pages: PuzzlePages): Promise<Uint8Array> {
  const { document, fonts } = await createDocument();
  const layout: Layout = { document, fonts, ...pageMargins(settings.trim, interiorPageCount(settings.puzzles)) };
  const { headings } = pages;

  drawTitlePage(layout, settings, text);
  drawHowToPage(layout, pages.howToPlay);
  headings.forEach((heading, index) => forPuzzle(index, () => drawPuzzlePage(layout, heading, pages, index)));
  for (let first = 0; first < headings.length; first += SOLUTIONS_PER_PAGE) {
    drawSolutionsPage(layout, headings.slice(first, first + SOLUTIONS_PER_PAGE), pages, first);
  }
  if (document.getPageCount() < interiorPageCount(headings.length)) addPage(document, layout.trim);
  return document.save();
}

/** Whether KDP lets the book be marked as large print. A maze has no text to read. */
export function isLargePrint(settings: PrintSettings): boolean {
  switch (settings.kind) {
    case 'word-search': return hasLargeLetters(settings);
    case 'sudoku': return hasLargeDigits(settings);
    // Clues and cell numbers are smaller than 16 pt.
    case 'crossword': return false;
    case 'maze': return false;
  }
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

function drawPuzzlePage(layout: Layout, heading: string, pages: PuzzlePages, index: number): void {
  const { page, area } = startNumberedPage(layout);
  const { bold } = layout.fonts;
  const size = fitTextSize(heading, bold, { ...area, height: 34 }, 24, 14);
  drawCentered(page, heading, area.x + area.width / 2, area.y + area.height - 24, { font: bold, size });
  pages.drawPuzzle(page, { ...area, height: area.height - HEADING_HEIGHT }, layout.fonts, index);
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
