import {
  concatTransformationMatrix, drawObject, PDFName, popGraphicsState, pushGraphicsState, type PDFPage,
} from '@cantoo/pdf-lib';
import type { Size } from '../kdp/rules.ts';
import type { Box } from './canvas.ts';

/** A black and white picture, one bit per dot. Each row starts on a new byte, and a 1 is white. */
export type LineArt = Size & { bits: Uint8Array };

/** A drawing that is ready for print, and what cleaning could not repair. */
export type CleanDrawing = { art: LineArt; problems: string[] };

/** Gives one drawing at a time, because a hundred of them take a lot of memory. Counts from 0. */
export type DrawingSource = (index: number) => Promise<CleanDrawing>;

/** Draws the picture as large as fits, in the middle of the area. With `fill` it covers the whole area. */
export function drawLineArt(page: PDFPage, { width, height, bits }: LineArt, area: Box, { fill = false } = {}): void {
  const { context } = page.doc;
  // The library stores pictures as full color. One bit per dot is all that lines need, and far smaller.
  const image = context.flateStream(bits, {
    Type: 'XObject', Subtype: 'Image', Width: width, Height: height, ColorSpace: 'DeviceGray', BitsPerComponent: 1,
  });
  const name = page.node.newXObject('Drawing', context.register(image));
  const scale = Math.min(area.width / width, area.height / height);
  const [drawnWidth, drawnHeight] = fill ? [area.width, area.height] : [width * scale, height * scale];
  const x = area.x + (area.width - drawnWidth) / 2;
  const y = area.y + (area.height - drawnHeight) / 2;
  page.pushOperators(
    pushGraphicsState(),
    concatTransformationMatrix(drawnWidth, 0, 0, drawnHeight, x, y),
    drawObject(PDFName.of(name.asString().slice(1))),
    popGraphicsState(),
  );
}
