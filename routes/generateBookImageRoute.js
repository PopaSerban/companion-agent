const express = require('express');
const { generateBookImageController } = require('../controllers/generateBookImageController');

const router = express.Router();

// POST /generate-book-image
router.post('/generate-book-image', generateBookImageController);

module.exports = router;
