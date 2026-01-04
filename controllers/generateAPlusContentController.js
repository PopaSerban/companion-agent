// controllers/generateAPlusContentController.js
// Controller for generating A+ content marketing images

const { generateAPlusContentImage } = require('../services/generateAPlusContentService');
const path = require('path');
const fs = require('fs/promises');
const { ensureFolderPath, getUserRootFolderName, sanitizeSegment } = require('../services/imagekit/folderService');
const { spendCredits, checkCredits, InsufficientCreditsError } = require('../services/supabase/creditsService');
const { incrementUserGenerations } = require('../services/supabase/usersService');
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

    // The auth middleware ensures req.user is present
    if (!req.user || !req.user.id) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const userId = req.user.id;

    // 1. Check if enough credits (1 credit)
    try {
      await checkCredits({ userId, amount: 1 });
    } catch (err) {
      if (err instanceof InsufficientCreditsError) {
        return res.status(402).json({ error: 'Insufficient credits' });
      }
      return next(err);
    }

    // 2. Generate A+ content image
    console.log(`[A+ Content] Processing request: ${validatedData.productDescription} in ${validatedData.niche}`);
    const result = await generateAPlusContentImage(validatedData);

    // 3. Deduct credits and increment generations on success
    try {
      await spendCredits({ userId, amount: 1, reason: 'image_generation' });
      await incrementUserGenerations(userId, 1);
    } catch (deductErr) {
      console.error('[A+ Content] Failed to deduct credits or increment generations:', deductErr.message);
      // We don't return error here because the generation was successful
    }

    // Optional per-user ImageKit upload under '/u_<id>[/a-plus-content/<folderName>]'
    let imageKit = null;
    try {
      if (USE_IMAGEKIT && userId && result && result.filePath) {
        const folderProvided = !!(payload.folder || payload.folderName);
        const folderSeg = folderProvided ? sanitizeSegment(validatedData.folderName) : null;
        const userRoot = getUserRootFolderName({ id: userId });
        
        // If folder is provided, use '/u_<id>/a-plus-content/<folderSeg>', else use '/u_<id>'
        const segments = folderSeg ? [userRoot, 'a-plus-content', folderSeg] : [userRoot];
        const absolutePath = await ensureFolderPath(segments);
        
        const imagekitService = require('../services/imagekit/imagekitService');
        const fileName = path.basename(result.filePath);
        const uploadRes = await imagekitService.uploadFile(result.filePath, fileName, absolutePath, ['a+']);
        imageKit = {
          url: uploadRes?.url,
          fileId: uploadRes?.fileId,
          absolutePath,
          logicalPath: folderSeg || '/'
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
