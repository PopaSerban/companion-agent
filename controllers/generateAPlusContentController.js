// controllers/generateAPlusContentController.js
// Controller for generating A+ content marketing images

const { generateAPlusContentImage } = require('../services/generateAPlusContentService');
const path = require('path');
const fs = require('fs/promises');
const { verifyToken } = require('../utils/jwt');
const { ensureFolderPath, getUserRootFolderName, sanitizeSegment } = require('../services/imagekit/folderService');
const { spendCredits, InsufficientCreditsError } = require('../services/mongoDb/creditsService');
const USE_IMAGEKIT = process.env.USE_IMAGEKIT === 'true' || false;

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
    // Expect raw JSON body; accept 'folder' alias for 'folderName'
    const payload = { ...req.body };
    if (payload && typeof payload.folder === 'string' && !payload.folderName) {
      payload.folderName = payload.folder;
    }
    const { productDescription, niche, folderName } = payload;
    console.log('[A+ Content] Received fields:', { productDescription, niche, folderName });

    // Validate the request body using Zod schema
    const parseResult = aPlusContentSchema.safeParse(payload);
    if (!parseResult.success) {
      // Forward Zod error to error handler
      return next(parseResult.error);
    }
    const validatedData = parseResult.data;

    // Normalize folderName
    validatedData.folderName = validatedData.folderName && typeof validatedData.folderName === 'string'
      ? validatedData.folderName.replace(/[^a-zA-Z0-9-_]/g, '_').toLowerCase()
      : 'default';

    // Determine userId (prefer auth middleware, fallback to Bearer token parsing)
    let userId = null;
    if (req.user && req.user.id) {
      userId = req.user.id;
    } else {
      const authHeader = req.headers && req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        try {
          const token = authHeader.slice(7);
          const payload = verifyToken(token);
          userId = payload && (payload.sub || payload._id || payload.id);
        } catch (_) {}
      }
    }

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Spend 1 credit before generating the A+ content image
    try {
      await spendCredits({ userId, amount: 1, reason: 'image_generation' });
    } catch (err) {
      if (err instanceof InsufficientCreditsError) {
        return res.status(402).json({ error: 'Insufficient credits' });
      }
      return next(err);
    }

    // Generate A+ content image
    console.log(`[A+ Content] Processing request: ${validatedData.productDescription} in ${validatedData.niche}`);
    const result = await generateAPlusContentImage(validatedData);

    // Optional per-user ImageKit upload under '/u_<id>/a-plus-content/<folderName>'
    let imageKit = null;
    try {
      if (USE_IMAGEKIT && userId && result && result.filePath) {
        const folderSeg = sanitizeSegment(validatedData.folderName || 'default');
        const userRoot = getUserRootFolderName({ id: userId });
        const absolutePath = await ensureFolderPath([userRoot, 'a-plus-content', folderSeg]);
        const imagekitService = require('../services/imagekit/imagekitService');
        const fileName = path.basename(result.filePath);
        const uploadRes = await imagekitService.uploadFile(result.filePath, fileName, absolutePath);
        imageKit = {
          url: uploadRes?.url,
          fileId: uploadRes?.fileId,
          absolutePath,
          logicalPath: `a-plus-content/${folderSeg}`
        };
        // Cleanup local file after successful upload
        try { await fs.unlink(result.filePath); } catch (_) {}
      }
    } catch (ikErr) {
      console.warn('[A+ Content] ImageKit upload skipped/failed:', ikErr?.message || ikErr);
    }

    // Return the result
    return res.json({
      success: true,
      filePath: result.filePath,
      prompt: result.prompt,
      folderName: validatedData.folderName,
      niche: validatedData.niche,
      imageKit
    });
  } catch (error) {
    next(error);
  }
}


module.exports = { generateAPlusContentController };
