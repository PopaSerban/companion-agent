import type { ColoringSettings, TitleText } from '../book.ts';
import { BLACK, createDocument, drawCentered, type Box } from './canvas.ts';
import { styleOf } from '../style.ts';
import { coloringPageCount, pageMargins } from './layout.ts';
import { drawLineArt, type LineArt } from './line-art.ts';
import { drawTitlePage, startPage, type Layout } from './pages.ts';

const COLOR_BOXES = { columns: 4, rows: 4, gap: 16 };

/** Title page, a page to try colors on, then every drawing on a right-hand page with an empty back. */
export async function drawColoringInterior(
  settings: ColoringSettings, text: TitleText, drawings: readonly LineArt[],
): Promise<Uint8Array> {
  const { document, fonts } = await createDocument(styleOf(settings));
  const layout: Layout = { document, fonts, ...pageMargins(settings.trim, coloringPageCount(drawings.length)) };

  drawTitlePage(layout, settings, text);
  startPage(layout);
  drawColorTestPage(layout);
  startPage(layout);
  for (const drawing of drawings) {
    const { page, area } = startPage(layout);
    drawLineArt(page, drawing, area);
    // Markers bleed through paper, so nothing is printed behind a drawing.
    startPage(layout);
  }
  return document.save();
}

function drawColorTestPage(layout: Layout): void {
  const { page, area } = startPage(layout);
  const { regular, headingFor } = layout.fonts;
  const center = area.x + area.width / 2;
  const top = area.y + area.height;
  const heading = 'This book belongs to';
  drawCentered(page, heading, center, top - 60, { font: headingFor(heading), size: 24 });
  const line = { y: top - 120, left: area.x + area.width * 0.15, right: area.x + area.width * 0.85 };
  page.drawLine({ start: { x: line.left, y: line.y }, end: { x: line.right, y: line.y }, thickness: 1, color: BLACK });
  drawCentered(page, 'Try your colors here', center, top - 190, { font: regular, size: 18 });
  for (const box of colorBoxes({ ...area, height: area.height - 220 })) {
    page.drawRectangle({ ...box, borderColor: BLACK, borderWidth: 1.5 });
  }
}

function colorBoxes({ x, y, width, height }: Box): Box[] {
  const { columns, rows, gap } = COLOR_BOXES;
  const side = Math.min((width - gap * (columns - 1)) / columns, (height - gap * (rows - 1)) / rows);
  const left = x + (width - side * columns - gap * (columns - 1)) / 2;
  return Array.from({ length: columns * rows }, (_, index) => ({
    x: left + (index % columns) * (side + gap),
    y: y + height - side - Math.floor(index / columns) * (side + gap),
    width: side,
    height: side,
  }));
}
