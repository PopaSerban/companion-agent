import type { PDFPage } from '@cantoo/pdf-lib';
import type { PrintSettings, TitleText } from '../book.ts';
import { readyPagesOf } from '../ready-pages.ts';
import { DEFAULT_STYLE, styleOf, type BookStyle } from '../style.ts';
import { forPuzzle } from '../puzzles/error.ts';
import { createDocument, drawCentered, drawParagraph, fitLineSize, paragraphHeight, type Box } from './canvas.ts';
import {
  bookPageCount, hasBleed, headingHeight, largeSolutionHeadings, needsEmptyFrontPage, PAGE_NUMBER_SPACE, pageMargins, puzzleSlots, solutionLayout,
} from './layout.ts';
import { drawLineArt, type DrawingSource } from './line-art.ts';
import { drawNamePage, drawThankYouPage, drawTitlePage, startPage, type Layout } from './pages.ts';
import type { PuzzlePages } from './puzzles/pages.ts';
import { findSizeProblem } from './sizes.ts';

const NOTICE_SIZE = 7.5;
const COLORING_HINT = 'Beside the puzzles are drawings for you to color.';

/**
 * Title page, name page, how-to page, the puzzles, the solutions, then the thank-you page.
 * The page of a missing drawing stays empty.
 */
export async function drawInterior(
  settings: PrintSettings, text: TitleText, pages: PuzzlePages, drawings?: DrawingSource,
): Promise<Uint8Array> {
  const problem = findSizeProblem(settings);
  if (problem) throw new Error(problem);
  const style = styleOf(settings);
  const { solutionsPerPage } = style;
  const { name, howToPlay, thankYou, thankYouText } = readyPagesOf(settings);
  const { document, fonts } = await createDocument(style);
  const layout: Layout = { document, fonts, ...pageMargins(settings.trim, bookPageCount(settings), hasBleed(settings)) };
  const { headings } = pages;
  const perPage = 'puzzlesPerPage' in settings ? settings.puzzlesPerPage ?? 1 : 1;

  drawTitlePage(layout, settings, text);
  if (needsEmptyFrontPage(settings)) startPage(layout);
  if (name) drawNamePage(layout);
  if (howToPlay) drawHowToPage(layout, settings.facingDrawings ? { ...pages, howToPlay: [...pages.howToPlay, COLORING_HINT] } : pages);
  for (let first = 0; first < headings.length; first += perPage) {
    drawPuzzlePage(layout, style, pages, first, perPage);
    if (settings.facingDrawings) await drawFacingPage(layout, first / perPage, drawings);
  }
  const solutionHeadings = pages.solutionHeadings ?? headings;
  for (let first = 0; first < headings.length; first += solutionsPerPage) {
    if (solutionsPerPage === 1) drawLargeSolutionPage(layout, style, solutionHeadings[first]!, pages, first);
    else drawSolutionsPage(layout, solutionsPerPage, solutionHeadings.slice(first, first + solutionsPerPage), pages, first);
  }
  if (thankYou) drawThankYouPage(layout, thankYouText);
  if (document.getPageCount() < bookPageCount({ ...settings, puzzles: headings.length })) startPage(layout);
  return document.save();
}

async function drawFacingPage(layout: Layout, index: number, drawings: DrawingSource | undefined): Promise<void> {
  const { page, area } = startPage(layout);
  if (!drawings) return;
  const { art } = await drawings(index);
  if (layout.bleed) drawLineArt(page, art, { x: 0, y: 0, ...page.getSize() }, { fill: true });
  else drawLineArt(page, art, area);
}

function startNumberedPage(layout: Layout): { page: PDFPage; area: Box } {
  const { page, area } = startPage(layout);
  drawCentered(page, String(layout.document.getPageCount()), area.x + area.width / 2, area.y, {
    font: layout.fonts.regular,
    size: 11,
  });
  return { page, area: { ...area, y: area.y + PAGE_NUMBER_SPACE, height: area.height - PAGE_NUMBER_SPACE } };
}

function drawHowToPage(layout: Layout, { howToPlay, notice }: PuzzlePages): void {
  const { page, area } = startPage(layout);
  const { headingFor, regular } = layout.fonts;
  const noticeStyle = { font: regular, size: NOTICE_SIZE };
  // Drawn at the bottom, and the text above it must stop there.
  const noticeHeight = notice ? paragraphHeight(notice, area.width, noticeStyle) : 0;
  if (notice) drawParagraph(page, notice, { ...area, height: noticeHeight }, noticeStyle);
  drawCentered(page, 'How to play', area.x + area.width / 2, area.y + area.height * 0.75, { font: headingFor('How to play'), size: 28 });
  let top = area.y + area.height * 0.7;
  for (const paragraph of [...howToPlay, 'The solutions are at the back of the book.']) {
    top = drawParagraph(page, paragraph, { ...area, y: area.y + noticeHeight, height: top - area.y - noticeHeight }, { font: regular, size: 17 }) - 14;
  }
}

function drawPuzzlePage(layout: Layout, { headingSize }: Required<BookStyle>, pages: PuzzlePages, first: number, perPage: number): void {
  const { page, area } = startNumberedPage(layout);
  const [largest, smallest] = perPage === 1 ? [headingSize, 14] : [16, 16];
  const headings = pages.headings.slice(first, first + perPage);
  headings.forEach((heading, position) => forPuzzle(first + position, () => {
    const slot = puzzleSlots(area, perPage)[position]!;
    const font = layout.fonts.headingFor(heading);
    const size = fitLineSize(heading, font, slot.width, largest, smallest);
    drawCentered(page, heading, slot.x + slot.width / 2, slot.y + slot.height - largest, { font, size });
    pages.drawPuzzle(page, { ...slot, height: slot.height - headingHeight(perPage, headingSize) }, layout.fonts, first + position);
  }));
}

function drawLargeSolutionPage(
  layout: Layout, { headingSize }: Required<BookStyle>, title: string, pages: PuzzlePages, index: number,
): void {
  const { page, area } = startNumberedPage(layout);
  const { headingFor } = layout.fonts;
  const { titleSize, height } = largeSolutionHeadings(headingSize);
  const centerX = area.x + area.width / 2;
  const top = area.y + area.height - headingSize;
  const font = headingFor(title);
  drawCentered(page, 'Solution', centerX, top, { font: headingFor('Solution'), size: headingSize });
  drawCentered(page, title, centerX, top - titleSize * 1.5, { font, size: fitLineSize(title, font, area.width, titleSize, 7) });

  const below = { ...area, height: area.height - height };
  if (pages.drawLargeSolution) {
    pages.drawLargeSolution(page, below, layout.fonts, index);
    return;
  }
  const side = Math.min(below.width, below.height);
  const square = { x: centerX - side / 2, y: below.y + (below.height - side) / 2, width: side, height: side };
  pages.drawSolution(page, square, layout.fonts, index);
}

function drawSolutionsPage(layout: Layout, perPage: number, headings: readonly string[], pages: PuzzlePages, first: number): void {
  const { page, area } = startNumberedPage(layout);
  const { headingFor } = layout.fonts;
  drawCentered(page, 'Solutions', area.x + area.width / 2, area.y + area.height - 20, { font: headingFor('Solutions'), size: 20 });

  const { columns, rows, cell, side } = solutionLayout(area, perPage, DEFAULT_STYLE.headingSize);
  headings.forEach((heading, position) => {
    const centerX = area.x + cell.width * ((position % columns) + 0.5);
    const cellTop = area.y + cell.height * (rows - Math.floor(position / columns));
    const font = headingFor(heading);
    const size = fitLineSize(heading, font, side, 12, 7);
    drawCentered(page, heading, centerX, cellTop - 16, { font, size });
    const square = { x: centerX - side / 2, y: cellTop - 24 - side, width: side, height: side };
    pages.drawSolution(page, square, layout.fonts, first + position);
  });
}
