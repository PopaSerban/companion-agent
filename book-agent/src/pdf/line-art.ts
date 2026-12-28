import {
  concatTransformationMatrix, drawObject, PDFName, popGraphicsState, pushGraphicsState, type PDFPage,
} from '@cantoo/pdf-lib';
import type { LineArt } from '../coloring/line-art.ts';
import type { Box } from './canvas.ts';

/** Draws the picture as large as fits, in the middle of the area. */
export function drawLineArt(page: PDFPage, { width, height, bits }: LineArt, area: Box): void {
  const { context } = page.doc;
  // The library stores pictures as full color. One bit per dot is all that lines need, and far smaller.
  const image = context.flateStream(bits, {
    Type: 'XObject', Subtype: 'Image', Width: width, Height: height, ColorSpace: 'DeviceGray', BitsPerComponent: 1,
  });
  const name = page.node.newXObject('Drawing', context.register(image));
  const scale = Math.min(area.width / width, area.height / height);
  const [drawnWidth, drawnHeight] = [width * scale, height * scale];
  const x = area.x + (area.width - drawnWidth) / 2;
  const y = area.y + (area.height - drawnHeight) / 2;
  page.pushOperators(
    pushGraphicsState(),
    concatTransformationMatrix(drawnWidth, 0, 0, drawnHeight, x, y),
    drawObject(PDFName.of(name.asString().slice(1))),
    popGraphicsState(),
  );
}
