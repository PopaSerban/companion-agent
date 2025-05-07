// utils/imageProcessing.js
// Utilities for upscaling images to Amazon KDP resolution and removing white pixels from transparent PNGs
// Uses sharp (https://sharp.pixelplumbing.com/) for efficient and high-quality image processing

const sharp = require('sharp');

// Amazon KDP recommended coloring book page size: 8.5 x 11 inches at 300 DPI
// Pixel dimensions: 2550 x 3300 px
const KDP_WIDTH = 2550;
const KDP_HEIGHT = 3300;

/**
 * Upscales an image buffer to Amazon KDP coloring book resolution (2550x3300 px, 300 DPI).
 * Optionally removes all white pixels (sets them to transparent) for PNGs.
 * @param {Buffer} inputBuffer - The input image buffer.
 * @param {Object} options
 * @param {boolean} options.removeWhite - If true, removes white pixels (default: true)
 * @returns {Promise<Buffer>} The processed image buffer (PNG)
 */
async function upscaleForKDP(inputBuffer, options = {}) {
  const { removeWhite = true, whiteThreshold = 160 } = options;

  // Upscale to KDP size first
  let image = sharp(inputBuffer)
    .resize(KDP_WIDTH, KDP_HEIGHT, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    })
    .ensureAlpha();

  if (removeWhite) {
    // Remove all pixels where R,G,B >= whiteThreshold (default 220)
    const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] >= whiteThreshold && data[i+1] >= whiteThreshold && data[i+2] >= whiteThreshold) {
        data[i+3] = 0;
      }
    }
    image = sharp(data, { raw: info }).png();
  } else {
    image = image.png();
  }

  return await image.toBuffer();
}

module.exports = {
  upscaleForKDP,
  KDP_WIDTH,
  KDP_HEIGHT
};
