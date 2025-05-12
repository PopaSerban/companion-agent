// controllers/generateAPlusContentController.js
// Controller for generating A+ content marketing images

const { generateAPlusContentImage } = require('../services/generateAPlusContentService');
const path = require('path');
const fs = require('fs/promises');

/**
 * Validates the request body for A+ content generation
 * 
 * @param {Object} body - Request body
 * @returns {Object} Normalized request data
 * @throws {Error} If validation fails
 */
function validateAPlusContentRequest(body) {
  const { productDescription, niche, folderName } = body;
  
  if (!productDescription || typeof productDescription !== 'string') {
    throw new Error('Product description is required and must be a string');
  }

  if (!niche || typeof niche !== 'string') {
    throw new Error('Target niche is required and must be a string');
  }

  // Default folder name if not provided or valid
  const normalizedFolderName = folderName && typeof folderName === 'string'
    ? folderName.replace(/[^a-zA-Z0-9-_]/g, '_').toLowerCase()
    : 'default';

  return {
    productDescription: productDescription.trim(),
    niche: niche.trim(),
    folderName: normalizedFolderName
  };
}

/**
 * Controller function for A+ content image generation endpoint
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
async function generateAPlusContentController(req, res) {
  try {
    // Expect raw JSON body
    const { productDescription, niche, folderName } = req.body;
    console.log('[A+ Content] Received fields:', { productDescription, niche, folderName });

    // Validate the request body
    let validatedData;
    try {
      validatedData = validateAPlusContentRequest(req.body);
    } catch (validationError) {
      console.error('[A+ Content] Validation error:', validationError.message);
      return res.status(400).json({ error: validationError.message });
    }

    // Generate A+ content image
    console.log(`[A+ Content] Processing request: ${validatedData.productDescription} in ${validatedData.niche}`);
    const result = await generateAPlusContentImage(validatedData);

    // Return the result
    return res.json({
      success: true,
      filePath: result.filePath,
      prompt: result.prompt,
      folderName: validatedData.folderName,
      niche: validatedData.niche
    });
  } catch (error) {
    console.error('[A+ Content] Controller error:', error);
    return res.status(500).json({ 
      error: error.message || 'An error occurred during A+ content image generation'
    });
  }
}


module.exports = { generateAPlusContentController };
