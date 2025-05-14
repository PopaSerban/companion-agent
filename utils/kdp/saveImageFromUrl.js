// Utility to download and save an image from a URL to generated-images/book-covers
const fs = require('fs');
const path = require('path');
const https = require('https');
const http = require('http');

/**
 * Downloads and saves an image from a URL to the specified directory
 * @param {string} imageUrl - The image URL (http/https)
 * @param {string} filename - The filename to save as (e.g. mycover.jpg)
 * @returns {Promise<string>} - Full path to saved file
 */
async function saveImageFromUrl(imageUrl, filename) {
  const dir = path.join(__dirname, '../generated-images/book-covers');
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
