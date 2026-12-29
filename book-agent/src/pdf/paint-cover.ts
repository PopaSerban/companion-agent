import { degrees, rgb, type PDFDocument, type PDFFont, type PDFImage, type PDFPage } from '@cantoo/pdf-lib';
import type { Mark, PictureMark } from '../cover/marks.ts';
import type { Size } from '../kdp/rules.ts';
import { fillWithPhoto } from './photo.ts';

/** Paints the marks of a cover on a page of its own. PDF files count from the bottom. */
export function paintCover<Font extends string>(
  document: PDFDocument, sheet: Size, marks: readonly Mark<Font>[], fonts: Record<Font, PDFFont>, pictures: ReadonlyMap<string, PDFImage>,
): void {
  const page = document.addPage([sheet.width, sheet.height]);
  for (const mark of marks) {
    if (mark.kind === 'picture') paintPicture(page, mark, pictures.get(mark.name)!, sheet.height);
    else if (mark.kind === 'text') {
      page.drawText(mark.text, {
        x: mark.x, y: sheet.height - mark.y, size: mark.size, font: fonts[mark.font], color: toColor(mark.fill), rotate: degrees(-(mark.angle ?? 0)),
      });
    } else {
      const paint = {
        ...(mark.fill && { color: toColor(mark.fill) }), ...(mark.stroke && { borderColor: toColor(mark.stroke), borderWidth: mark.lineWidth ?? 1 }),
      };
      if (mark.kind === 'path') page.drawSvgPath(mark.path, { x: 0, y: sheet.height, ...paint });
      else page.drawRectangle({ x: mark.x, y: sheet.height - mark.y - mark.height, width: mark.width, height: mark.height, ...paint });
    }
  }
}

function paintPicture(page: PDFPage, { x, y, width, height, angle = 0 }: PictureMark, image: PDFImage, sheetHeight: number): void {
  const box = { x, y: sheetHeight - y - height, width, height };
  if (angle === 0) {
    fillWithPhoto(page, image, box);
    return;
  }
  // A PDF turns a picture around its bottom left corner, a cover around the middle.
  const turn = (-angle * Math.PI) / 180;
  const [halfWidth, halfHeight] = [width / 2, height / 2];
  page.drawImage(image, {
    x: box.x + halfWidth - halfWidth * Math.cos(turn) + halfHeight * Math.sin(turn),
    y: box.y + halfHeight - halfWidth * Math.sin(turn) - halfHeight * Math.cos(turn),
    width, height, rotate: degrees(-angle),
  });
}

function toColor(hex: string) {
  const [red, green, blue] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255) as [number, number, number];
  return rgb(red, green, blue);
}
