import sharp, { type Sharp } from 'sharp';
import { DPI, pixelsWithBleed, type BookSize } from './bookSizes.ts';

// 8.5 x 11 inches at the resolution that KDP asks for.
const WIDTH = 8.5 * DPI;
const HEIGHT = 11 * DPI;
// KDP wants up to 0.375 inches free at the spine, and either side can be the spine.
const MARGIN = 113;
const ALMOST_WHITE = 160;
const NOTHING = { r: 0, g: 0, b: 0, alpha: 0 };

const withMargin = (drawing: Sharp) =>
  drawing
    .resize(WIDTH - 2 * MARGIN, HEIGHT - 2 * MARGIN, { fit: 'contain', background: NOTHING })
    .extend({ top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN, background: NOTHING });

/** The model's shape is not exactly the shape of the page, so a thin strip can fall away. */
const toTheEdge = (drawing: Sharp, size: BookSize) => drawing.resize({ ...pixelsWithBleed(size), fit: 'cover' });

/**
 * Enlarges a drawing to a letter page with a safe margin, or to a whole page of a book with bleed.
 * Makes the paper transparent, so that only the lines remain.
 */
export async function toPrintPage(drawing: Buffer, fills?: BookSize): Promise<Buffer> {
  const picture = sharp(drawing).ensureAlpha();
  const { data, info } = await (fills ? toTheEdge(picture, fills) : withMargin(picture))
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let i = 0; i < data.length; i += 4) {
    if (data[i]! >= ALMOST_WHITE && data[i + 1]! >= ALMOST_WHITE && data[i + 2]! >= ALMOST_WHITE) data[i + 3] = 0;
  }
  return sharp(data, { raw: info }).withMetadata({ density: DPI }).png().toBuffer();
}
