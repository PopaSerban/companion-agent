// routes/generateAPlusContentRoute.js
// Route for generating A+ content marketing images

const express = require('express');
const router = express.Router();
const { generateAPlusContentController } = require('../controllers/generateAPlusContentController');

/**
 * @route POST /generate-a-plus-content
 * @description Generate a professional A+ content marketing image for a product with AI-optimized setting
 * @access Public
 * @param {file} productImage - The product image file
 * @param {string} productDescription - Description of what to extract/focus on from the image
 * @param {string} niche - Target market niche
 * @param {string} folderName - (Optional) Name of folder to save image in
 * 
 * @note The AI will automatically determine the optimal setting based on the product and niche
 */
router.post('/generate-a-plus-content', generateAPlusContentController);

module.exports = router;
