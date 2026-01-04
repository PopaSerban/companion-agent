const { generateFalBookCover, TEMPLATE_DIMENSIONS } = require('../services/kdp/generateFalBookCoverService');
const { upsertGenerationByUserAndFolder } = require('../services/supabase/generationsService');
const { ensureFolderPath, getUserRootFolderName, sanitizeSegment } = require('../services/imagekit/folderService');
const { spendCredits, checkCredits, InsufficientCreditsError } = require('../services/supabase/creditsService');
const { incrementUserGenerations } = require('../services/supabase/usersService');
const { verifyAndAddTags } = require('../services/supabase/userTagsService');

const USE_IMAGEKIT = process.env.USE_IMAGEKIT === 'true' || false;

async function generateFalBookCoverController(req, res, next) {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const userId = req.user.id;

    // Extract parameters
    const {
      niche,
      author,
      title,
      subtitle,
      coverDescription,
      frontObjects,
      backObjects,
      coverDimension = '6x9',
      folder,
      enableWebSearch = true
    } = req.body;

    // Validation
    if (!niche || typeof niche !== 'string') {
      return res.status(400).json({ error: 'niche is required and must be a string' });
    }
    if (!author || typeof author !== 'string') {
      return res.status(400).json({ error: 'author is required and must be a string' });
    }
    if (!title || typeof title !== 'string') {
      return res.status(400).json({ error: 'title is required and must be a string' });
    }

    // Validate cover dimension
    if (!TEMPLATE_DIMENSIONS[coverDimension]) {
      return res.status(400).json({
        error: `Invalid coverDimension: ${coverDimension}`,
        validOptions: Object.keys(TEMPLATE_DIMENSIONS)
      });
    }

    // Parse arrays
    const parsedFrontObjects = Array.isArray(frontObjects) 
      ? frontObjects 
      : (typeof frontObjects === 'string' ? frontObjects.split(',').map(s => s.trim()) : []);
    
    const parsedBackObjects = Array.isArray(backObjects)
      ? backObjects
      : (typeof backObjects === 'string' ? backObjects.split(',').map(s => s.trim()) : []);

    // Handle reference images from uploaded files
    const referenceImages = [];
    if (req.files && Array.isArray(req.files)) {
      for (const file of req.files) {
        const base64 = file.buffer.toString('base64');
        referenceImages.push(`data:${file.mimetype};base64,${base64}`);
      }
    }

    // Setup ImageKit folder and verify tags
    const rawFolder = folder || '';
    const subFolder = rawFolder ? sanitizeSegment(rawFolder) : '';
    let absoluteImageKitFolder = null;
    
    // Prepare tags and verify user has them
    const imageTags = ['cover', 'fal-book-cover', coverDimension, niche.toLowerCase().replace(/\s+/g, '-')];
    await verifyAndAddTags(userId, imageTags);
    
    if (USE_IMAGEKIT && userId) {
      const userRoot = getUserRootFolderName({ id: userId });
      const segments = subFolder 
        ? [userRoot, subFolder] 
        : [userRoot];
      absoluteImageKitFolder = await ensureFolderPath(segments);
      console.log(`[FAL BOOK COVER] ImageKit folder: ${absoluteImageKitFolder}`);
    }

    // Check credits (5 credits for 4K resolution)
    const creditsRequired = 5;
    try {
      await checkCredits({ userId, amount: creditsRequired });
    } catch (err) {
      if (err instanceof InsufficientCreditsError) {
        return res.status(402).json({ error: 'Insufficient credits', required: creditsRequired });
      }
      return next(err);
    }

    // Generate cover
    console.log(`[FAL BOOK COVER] Generating cover for "${title}" by ${author}`);
    const result = await generateFalBookCover({
      niche,
      author,
      title,
      subtitle,
      coverDescription,
      frontObjects: parsedFrontObjects,
      backObjects: parsedBackObjects,
      coverDimension,
      folder: subFolder,
      imageKitFolder: absoluteImageKitFolder,
      tags: imageTags,
      referenceImages,
      enableWebSearch
    });

    // Deduct credits and increment generations
    try {
      await spendCredits({ userId, amount: creditsRequired, reason: 'image_generation' });
      await incrementUserGenerations(userId, 1);
    } catch (deductErr) {
      console.error('[FAL BOOK COVER] Failed to deduct credits:', deductErr.message);
    }

    // Persist to database
    try {
      const folderName = subFolder || 'root';
      const folderPath = subFolder ? `fal-book-covers/${subFolder}` : 'fal-book-covers';
      const imageKitUrls = Array.isArray(result.imageKitUrls) ? result.imageKitUrls : [];
      const imageUrls = imageKitUrls.length > 0 
        ? imageKitUrls 
        : (Array.isArray(result.savedFilePaths) ? result.savedFilePaths : []);
      
      const descriptions = [
        `Title: ${title}`,
        `Author: ${author}`,
        `Niche: ${niche}`,
        `Dimension: ${coverDimension}`,
        coverDescription || ''
      ].filter(Boolean);

      const generationDoc = {
        userId,
        folderName,
        folderPath,
        descriptions,
        imageUrls,
        generationType: 'fal-book-cover'
      };

      await upsertGenerationByUserAndFolder(generationDoc);
      console.log('[FAL BOOK COVER] Persisted to database');
    } catch (dbErr) {
      console.warn('[FAL BOOK COVER] DB persistence failed:', dbErr.message);
    }

    res.json({
      success: true,
      title,
      author,
      niche,
      coverDimension,
      creditsSpent: creditsRequired,
      referenceImagesUsed: referenceImages.length,
      imageKitUrls: result.imageKitUrls || [],
      templateUsed: result.templateUsed,
      dimensions: result.dimensions
    });
  } catch (error) {
    next(error);
  }
}

module.exports = { generateFalBookCoverController };
