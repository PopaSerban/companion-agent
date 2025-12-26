// Controller for /generate-kdp-cover endpoint
const { generateKdpCover } = require('../services/kdp/generateKdpCoverService');
const { upsertGenerationByUserAndFolder } = require('../services/supabase/generationsService');
const { ensureFolderPath, getUserRootFolderName, sanitizeSegment } = require('../services/imagekit/folderService');
const { spendCredits, InsufficientCreditsError } = require('../services/supabase/creditsService');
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
    const subFolder = sanitizeSegment(rawFolder);
    let absoluteImageKitFolder = null; // e.g., '/u_<id>/cover-photos[/<sub>]'
    if (USE_IMAGEKIT && userId) {
      const userRoot = getUserRootFolderName({ id: userId });
      const segs = subFolder ? [userRoot, 'cover-photos', subFolder] : [userRoot, 'cover-photos'];
      absoluteImageKitFolder = await ensureFolderPath(segs);
      console.log(`[KDP COVER] Ensured ImageKit folder: ${absoluteImageKitFolder}`);
    }

    // Spend 1 credit before generating the cover
    try {
      await spendCredits({ userId, amount: 1, reason: 'image_generation' });
    } catch (err) {
      if (err instanceof InsufficientCreditsError) {
        return res.status(402).json({ error: 'Insufficient credits' });
      }
      return next(err);
    }

    // Pass absolute ImageKit folder to service (service does not create folders internally)
    const result = await generateKdpCover({ ...req.body, imageKitFolder: absoluteImageKitFolder });

    // Best-effort persistence: append to user's 'cover-photos' generation doc
    try {
      const folderName = 'cover-photos';
      const folderPath = subFolder ? `cover-photos/${subFolder}` : 'cover-photos';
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
