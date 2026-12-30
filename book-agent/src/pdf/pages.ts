import type { PDFDocument, PDFPage } from '@cantoo/pdf-lib';
import type { TitleText } from '../book.ts';
import { addPage, balanceText, BLACK, drawCentered, drawParagraph, fitLineSize, fitTextSize, type Box, type Fonts } from './canvas.ts';
import { BLEED, inches, interiorPageSize } from '../kdp/rules.ts';
import { printArea, type Margins } from './layout.ts';

export type Layout = Margins & { document: PDFDocument; fonts: Fonts };

/** Adds a page and gives the part inside its margins. The wide margin is on the side of the spine. */
export function startPage(layout: Layout): { page: PDFPage; area: Box } {
  const { document, trim, bleed, insideMargin, outsideMargin } = layout;
  const page = addPage(document, interiorPageSize(trim, bleed));
  const cut = bleed ? inches(BLEED) : 0;
  const isRightHandPage = document.getPageCount() % 2 === 1;
  // The bleed is on every side but the one at the spine.
  const x = isRightHandPage ? insideMargin : cut + outsideMargin;
  return { page, area: { x, y: cut + outsideMargin, ...printArea(layout) } };
}

export function drawTitlePage(layout: Layout, { author, layoutVersion }: { author: string; layoutVersion?: 2 | undefined }, { title, subtitle }: TitleText): void {
  const { page, area } = startPage(layout);
  const { regular } = layout.fonts;
  const titleFont = layout.fonts.headingFor(title);
  const titleBox = { ...area, y: area.y + area.height * 0.5, height: area.height * 0.3 };
  const titleSize = fitTextSize(title, titleFont, titleBox, 44, 20);
  const balance: typeof balanceText = layoutVersion ? balanceText : (text) => text;
  const titleBottom = drawParagraph(page, balance(title, titleFont, titleSize, area.width), titleBox, { font: titleFont, size: titleSize });
  if (subtitle) {
    const subtitleBox = { ...area, y: titleBottom - 130, height: 110 };
    drawParagraph(page, balance(subtitle, regular, 18, area.width), subtitleBox, { font: regular, size: 18 });
  }
  drawCentered(page, author, area.x + area.width / 2, area.y + 40, { font: regular, size: 16 });
}

/** "This book belongs to", with a line to write a name on. `y` is the baseline of the heading. */
export function drawNameLine(page: PDFPage, { x, width }: Box, y: number, { headingFor }: Fonts, size: number): void {
  const heading = 'This book belongs to';
  const font = headingFor(heading);
  drawCentered(page, heading, x + width / 2, y, { font, size: fitLineSize(heading, font, width * 0.9, size, 14) });
  const line = y - size * 2.5;
  page.drawLine({ start: { x: x + width * 0.15, y: line }, end: { x: x + width * 0.85, y: line }, thickness: 1, color: BLACK });
}

export function drawNamePage(layout: Layout): void {
  const { page, area } = startPage(layout);
  drawFrame(page, area);
  drawNameLine(page, area, area.y + area.height * 0.58, layout.fonts, 32);
}

export function drawThankYouPage(layout: Layout, text: string): void {
  const { page, area } = startPage(layout);
  const { regular, headingFor } = layout.fonts;
  drawFrame(page, area);
  const heading = 'Thank you!';
  drawCentered(page, heading, area.x + area.width / 2, area.y + area.height * 0.7, { font: headingFor(heading), size: 36 });
  const box = { x: area.x + 36, y: area.y + 24, width: area.width - 72, height: area.height * 0.7 - 60 };
  drawParagraph(page, text, box, { font: regular, size: fitTextSize(text, regular, box, 16, 10) });
}

/** Two lines around a page that has no puzzle. */
function drawFrame(page: PDFPage, { x, y, width, height }: Box): void {
  page.drawRectangle({ x, y, width, height, borderColor: BLACK, borderWidth: 2 });
  page.drawRectangle({ x: x + 6, y: y + 6, width: width - 12, height: height - 12, borderColor: BLACK, borderWidth: 0.75 });
}
