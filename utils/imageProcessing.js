// utils/imageProcessing.js
// Uses sharp (https://sharp.pixelplumbing.com/) for efficient and high-quality image processing

const sharp = require('sharp');

/**
 * Resizes an image to exactly 300x300 pixels while maintaining aspect ratio.
 * If the original image is not square, it will be centered with transparent padding.
 * @param {Buffer} inputBuffer - The input image buffer
 * @param {Object} options
 * @param {string} options.format - Output format ('png', 'jpeg', 'webp'), defaults to 'png'
 * @param {boolean} options.fit - Fit method: 'contain' (default) or 'cover'
 * @param {Object} options.background - Background color for padding (defaults to transparent)
 * @returns {Promise<Buffer>} - The resized image as a buffer
 */
async function resizeToSquare(inputBuffer, options = {}) {
  const {
    format = 'png',
    fit = 'contain',
    background = { r: 0, g: 0, b: 0, alpha: 0 }
  } = options;

  const SQUARE_SIZE = 300; // 300x300 pixels

  // Process the image with sharp
  let image = sharp(inputBuffer)
    .resize(SQUARE_SIZE, SQUARE_SIZE, {
      fit, // 'contain' preserves aspect ratio with padding, 'cover' crops to fill
      background,
      position: 'center'
    });

  // Set output format
  switch (format.toLowerCase()) {
    case 'jpeg':
    case 'jpg':
      image = image.jpeg({ quality: 90 });
      break;
    case 'webp':
      image = image.webp({ quality: 90 });
      break;
    default:
      // Default to PNG with transparency
      image = image.png();
  }

  return await image.toBuffer();
}

module.exports = {
  resizeToSquare
};
