import sharp from 'sharp';

// 8.5 x 11 inches at the 300 DPI that KDP asks for.
const WIDTH = 2550;
const HEIGHT = 3300;
const ALMOST_WHITE = 160;

/** Enlarges a drawing to a full page and makes the paper transparent, so that only the lines remain. */
export async function toPrintPage(drawing: Buffer): Promise<Buffer> {
  const { data, info } = await sharp(drawing)
    .resize(WIDTH, HEIGHT, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  for (let i = 0; i < data.length; i += 4) {
    if (data[i]! >= ALMOST_WHITE && data[i + 1]! >= ALMOST_WHITE && data[i + 2]! >= ALMOST_WHITE) data[i + 3] = 0;
  }
  return sharp(data, { raw: info }).withMetadata({ density: 300 }).png().toBuffer();
}
