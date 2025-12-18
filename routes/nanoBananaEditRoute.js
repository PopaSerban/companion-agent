const express = require('express');
const multer = require('multer');
const router = express.Router();
const { nanoBananaEditController } = require('../controllers/nanoBananaEditController');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    files: 8
  }
});

router.post('/edit-image-pro', upload.array('images', 8), nanoBananaEditController);

module.exports = router;
