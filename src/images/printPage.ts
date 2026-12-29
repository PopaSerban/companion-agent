import sharp, { type Region, type Sharp } from 'sharp';
import { DPI, pixelsWithBleed, type BookSize } from './bookSizes.ts';

// 8.5 x 11 inches at the resolution that KDP asks for.
const WIDTH = 8.5 * DPI;
const HEIGHT = 11 * DPI;
// KDP wants up to 0.375 inches free at the spine, and either side can be the spine.
const MARGIN = 113;
const ALMOST_WHITE = 160;
/** As a share of the width. */
const DEEPEST_FRAME = 0.02;
const NOTHING = { r: 0, g: 0, b: 0, alpha: 0 };

const withMargin = (drawing: Sharp) =>
  drawing
    .resize(WIDTH - 2 * MARGIN, HEIGHT - 2 * MARGIN, { fit: 'contain', background: NOTHING })
    .extend({ top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN, background: NOTHING });

/** Models like to close a full page with a thin line along each side. Finds the part inside it. */
async function insideFrame(drawing: Buffer): Promise<Region> {
  const { data, info } = await sharp(drawing).flatten({ background: 'white' }).greyscale().toColourspace('b-w').raw().toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const isLine = (length: number, dotAt: (along: number) => number) => {
    let dark = 0;
    for (let along = 0; along < length; along++) if (data[dotAt(along)]! < 128) dark++;
    return dark > length * 0.9;
  };
  const thickness = (length: number, dotAt: (along: number, depth: number) => number) => {
    let depth = 0;
    while (depth < width * DEEPEST_FRAME && isLine(length, (along) => dotAt(along, depth))) depth++;
    // The soft edge of the line goes too.
    return depth && depth + 2;
  };
  const left = thickness(height, (row, depth) => row * width + depth);
  const right = thickness(height, (row, depth) => row * width + width - 1 - depth);
  const top = thickness(width, (column, depth) => depth * width + column);
  const bottom = thickness(width, (column, depth) => (height - 1 - depth) * width + column);
  return { left, top, width: width - left - right, height: height - top - bottom };
}

/** The model's shape is not exactly the shape of the page, so a thin strip can fall away. */
const toTheEdge = (drawing: Sharp, inside: Region, size: BookSize) => drawing.extract(inside).resize({ ...pixelsWithBleed(size), fit: 'cover' });

/**
 * Enlarges a drawing to a letter page with a safe margin, or to a whole page of a book with bleed.
 * Makes the paper transparent, so that only the lines remain.
 */
export async function toPrintPage(drawing: Buffer, fills?: BookSize): Promise<Buffer> {
  const picture = sharp(drawing).ensureAlpha();
  const { data, info } = await (fills ? toTheEdge(picture, await insideFrame(drawing), fills) : withMargin(picture))
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let i = 0; i < data.length; i += 4) {
    if (data[i]! >= ALMOST_WHITE && data[i + 1]! >= ALMOST_WHITE && data[i + 2]! >= ALMOST_WHITE) data[i + 3] = 0;
  }
  return sharp(data, { raw: info }).withMetadata({ density: DPI }).png().toBuffer();
}
