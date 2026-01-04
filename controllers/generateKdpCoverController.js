// Controller for /generate-kdp-cover endpoint
const { generateKdpCover } = require('../services/kdp/generateKdpCoverService');
const { upsertGenerationByUserAndFolder } = require('../services/supabase/generationsService');
const { ensureFolderPath, getUserRootFolderName, sanitizeSegment } = require('../services/imagekit/folderService');
const { spendCredits, checkCredits, InsufficientCreditsError } = require('../services/supabase/creditsService');
const { incrementUserGenerations } = require('../services/supabase/usersService');
const USE_IMAGEKIT = process.env.USE_IMAGEKIT === 'true' || false;

async function generateKdpCoverController(req, res, next) {
  try {
    // The auth middleware ensures req.user is present
    if (!req.user || !req.user.id) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    const userId = req.user.id;

    // Optional per-user ImageKit subfolder under 'cover-photos'
    const rawFolder = (req.body && (req.body.folder || req.body.folderName)) || '';
    const subFolder = rawFolder ? sanitizeSegment(rawFolder) : '';
    let absoluteImageKitFolder = null; // e.g., '/u_<id>[/cover-photos/<sub>]'
    if (USE_IMAGEKIT && userId) {
      const userRoot = getUserRootFolderName({ id: userId });
      // If folder is provided, use '/u_<id>/cover-photos[/<sub>]', else use '/u_<id>'
      const segments = subFolder ? [userRoot, 'cover-photos', subFolder] : [userRoot];
      absoluteImageKitFolder = await ensureFolderPath(segments);
      console.log(`[KDP COVER] Ensured ImageKit folder: ${absoluteImageKitFolder}`);
    }

    // 1. Check if enough credits (1 credit)
    try {
      await checkCredits({ userId, amount: 1 });
    } catch (err) {
      if (err instanceof InsufficientCreditsError) {
        return res.status(402).json({ error: 'Insufficient credits' });
      }
      return next(err);
    }

    // 2. Generate cover
    // Pass absolute ImageKit folder and tags to service (service does not create folders internally)
    const result = await generateKdpCover({ ...req.body, imageKitFolder: absoluteImageKitFolder, tags: ['cover'] });

    // 3. Deduct credits and increment generations on success
    try {
      await spendCredits({ userId, amount: 1, reason: 'image_generation' });
      await incrementUserGenerations(userId, 1);
    } catch (deductErr) {
      console.error('[KDP COVER] Failed to deduct credits or increment generations:', deductErr.message);
    }

    // Best-effort persistence: append to user's 'cover-photos' generation doc
    try {
      const folderName = subFolder || 'root';
      const folderPath = subFolder ? `cover-photos/${subFolder}` : '/';
      const imageKitUrls = Array.isArray(result.imageKitUrls) ? result.imageKitUrls : [];
      const imageUrls = (imageKitUrls.length ? imageKitUrls : (Array.isArray(result.savedFilePaths) ? result.savedFilePaths : []));
      const descriptions = result.coverPrompt ? [String(result.coverPrompt)] : [];

      const generationDoc = {
        userId,
        folderName,
        folderPath,
        descriptions,
        imageUrls,
        generationType: 'cover'
      };

      await upsertGenerationByUserAndFolder(generationDoc);
      console.log('[KDP COVER] Persisted generation document', {
        userId,
        folderPath
      });
    } catch (dbErr) {
      console.warn('[KDP COVER] Skipped DB persistence', {
        message: dbErr && dbErr.message,
        code: dbErr && dbErr.code,
        name: dbErr && dbErr.name
      });
    }

    res.json(result);
  } catch (error) {
    next(error);
  }
}

module.exports = { generateKdpCoverController };
