import sharp from 'sharp';

// 8.5 x 11 inches at the 300 DPI that KDP asks for.
const WIDTH = 2550;
const HEIGHT = 3300;
// KDP wants up to 0.375 inches free at the spine, and either side can be the spine.
const MARGIN = 113;
const ALMOST_WHITE = 160;
const NOTHING = { r: 0, g: 0, b: 0, alpha: 0 };

/** Enlarges a drawing to a full page with a safe margin and makes the paper transparent, so that only the lines remain. */
export async function toPrintPage(drawing: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(drawing)
    .ensureAlpha()
    .resize(WIDTH - 2 * MARGIN, HEIGHT - 2 * MARGIN, { fit: 'contain', background: NOTHING })
    .extend({ top: MARGIN, bottom: MARGIN, left: MARGIN, right: MARGIN, background: NOTHING })
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let i = 0; i < data.length; i += 4) {
    if (data[i]! >= ALMOST_WHITE && data[i + 1]! >= ALMOST_WHITE && data[i + 2]! >= ALMOST_WHITE) data[i + 3] = 0;
  }
  return sharp(data, { raw: info }).withMetadata({ density: 300 }).png().toBuffer();
}
