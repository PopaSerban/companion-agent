const express = require('express');
const router = express.Router();
const multer = require('multer');
const { generateFalBookCoverController } = require('../../controllers/generateFalBookCoverController');

// Configure multer for file uploads (reference images)
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB per file
    files: 5 // Max 5 reference images
  },
  fileFilter: (req, file, cb) => {
    const allowedMimes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (allowedMimes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('Invalid file type. Only JPEG, PNG, and WebP images are allowed.'));
    }
  }
});

router.post('/generate-fal-book-cover', upload.array('referenceImages', 5), generateFalBookCoverController);

module.exports = router;
