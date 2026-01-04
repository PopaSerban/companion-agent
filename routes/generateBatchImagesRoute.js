const express = require('express');
const router = express.Router();
const { generateBatchImagesController } = require('../controllers/generateBatchImagesController');

router.post('/images/generate-batch', generateBatchImagesController);
router.post('/generate-batch-images', generateBatchImagesController);

module.exports = router;
