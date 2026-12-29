import type { PDFDocument, PDFPage } from '@cantoo/pdf-lib';
import type { TitleText } from '../book.ts';
import { addPage, drawCentered, drawParagraph, fitTextSize, type Box, type Fonts } from './canvas.ts';
import { printArea, type Margins } from './layout.ts';

export type Layout = Margins & { document: PDFDocument; fonts: Fonts };

/** Adds a page and gives the part inside its margins. The wide margin is on the side of the spine. */
export function startPage(layout: Layout): { page: PDFPage; area: Box } {
  const { document, trim, insideMargin, outsideMargin } = layout;
  const page = addPage(document, trim);
  const isRightHandPage = document.getPageCount() % 2 === 1;
  const x = isRightHandPage ? insideMargin : outsideMargin;
  return { page, area: { x, y: outsideMargin, ...printArea(layout) } };
}

export function drawTitlePage(layout: Layout, { author }: { author: string }, { title, subtitle }: TitleText): void {
  const { page, area } = startPage(layout);
  const { regular } = layout.fonts;
  const titleFont = layout.fonts.headingFor(title);
  const titleBox = { ...area, y: area.y + area.height * 0.5, height: area.height * 0.3 };
  const titleSize = fitTextSize(title, titleFont, titleBox, 44, 20);
  const titleBottom = drawParagraph(page, title, titleBox, { font: titleFont, size: titleSize });
  if (subtitle) {
    const subtitleBox = { ...area, y: titleBottom - 130, height: 110 };
    drawParagraph(page, subtitle, subtitleBox, { font: regular, size: 18 });
  }
  drawCentered(page, author, area.x + area.width / 2, area.y + 40, { font: regular, size: 16 });
}
