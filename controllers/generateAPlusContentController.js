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
const { aPlusContentSchema } = require('../utils/validation');


/**
 * Controller function for A+ content image generation endpoint
 * 
 * @param {Object} req - Express request object
 * @param {Object} res - Express response object
 */
async function generateAPlusContentController(req, res, next) {
  try {
    // Expect raw JSON body
    const { productDescription, niche, folderName } = req.body;
    console.log('[A+ Content] Received fields:', { productDescription, niche, folderName });

    // Validate the request body using Zod schema
    const parseResult = aPlusContentSchema.safeParse(req.body);
    if (!parseResult.success) {
      // Forward Zod error to error handler
      return next(parseResult.error);
    }
    const validatedData = parseResult.data;

    // Normalize folderName
    validatedData.folderName = validatedData.folderName && typeof validatedData.folderName === 'string'
      ? validatedData.folderName.replace(/[^a-zA-Z0-9-_]/g, '_').toLowerCase()
      : 'default';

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
    next(error);
  }
}


module.exports = { generateAPlusContentController };
