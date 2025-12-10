const path = require('path');
const fs = require('fs');

// Root directory for all generated content
const ROOT_DIR = path.join(__dirname, '..');

// Main directories (store generated assets in a git-ignored cache)
const GENERATED_DIR = path.join(ROOT_DIR, '.cache', 'generated');
const IMAGES_DIR = path.join(GENERATED_DIR, 'images');

// Subdirectories
const PATHS = {
  // Main directories
  ROOT: ROOT_DIR,
  GENERATED: GENERATED_DIR,
  IMAGES: IMAGES_DIR,
  
  // Specific image directories
  A_PLUS_CONTENT: path.join(IMAGES_DIR, 'a-plus-content'),
  BOOK_COVERS: path.join(IMAGES_DIR, 'book-covers'),
  COVER_PHOTOS: path.join(IMAGES_DIR, 'cover-photos'),
  KBI_BATCH: path.join(IMAGES_DIR, 'kbi-batch'),
  
  // Ensure all directories exist
  ensureDirectories: () => {
    const dirs = [
      GENERATED_DIR,
      IMAGES_DIR,
      path.join(IMAGES_DIR, 'a-plus-content'),
      path.join(IMAGES_DIR, 'book-covers'),
      path.join(IMAGES_DIR, 'cover-photos'),
      path.join(IMAGES_DIR, 'kbi-batch')
    ];
    
    for (const dir of dirs) {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
    }
  }
};

// Ensure directories exist when this module is loaded
PATHS.ensureDirectories();

module.exports = PATHS;
