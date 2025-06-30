// Utility to download and save an image from a URL to the centralized images directory
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');
const PATHS = require('../../config/paths');

/**
 * Downloads and saves an image from a URL to the specified directory
 * @param {string} imageUrl - The URL of the image to download
 * @param {string} filename - The filename to save as (e.g. mycover.jpg)
 * @param {string} [targetDir] - Optional target directory (defaults to PATHS.BOOK_COVERS)
 * @returns {Promise<string>} - Full path to saved file
 */
async function saveImageFromUrl(imageUrl, filename, targetDir = PATHS.BOOK_COVERS) {
  const dir = targetDir;
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const filePath = path.join(dir, filename);
  const proto = imageUrl.startsWith('https') ? https : http;
  return new Promise((resolve, reject) => {
    const file = fs.createWriteStream(filePath);
    proto.get(imageUrl, (response) => {
      if (response.statusCode !== 200) {
        return reject(new Error('Failed to get image: ' + response.statusCode));
      }
      response.pipe(file);
      file.on('finish', () => {
        file.close(() => resolve(filePath));
      });
    }).on('error', (err) => {
      fs.unlink(filePath, () => reject(err));
    });
  });
}

module.exports = { saveImageFromUrl };
