import {
  clip, endPath, popGraphicsState, pushGraphicsState, rectangle, type PDFImage, type PDFPage,
} from '@cantoo/pdf-lib';
import type { Box } from './canvas.ts';

/** Fills the box with the picture. What does not fit is cut off evenly on both sides. */
export function fillWithPhoto(page: PDFPage, image: PDFImage, box: Box): void {
  const scale = Math.max(box.width / image.width, box.height / image.height);
  const [width, height] = [image.width * scale, image.height * scale];
  page.pushOperators(pushGraphicsState(), rectangle(box.x, box.y, box.width, box.height), clip(), endPath());
  page.drawImage(image, { x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height });
  page.pushOperators(popGraphicsState());
}
