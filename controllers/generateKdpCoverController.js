// Controller for /generate-kdp-cover endpoint
const { generateKdpCover } = require('../services/kdp/generateKdpCoverService');
const { connectToDatabase } = require('../services/mongoDb/mongoClient');
const { ensureIndexes, buildGenerationDoc, upsertGenerationByUserAndFolder } = require('../services/mongoDb/generationsService');
const { ensureFolderPath, buildUserSubfolderPath } = require('../services/imagekit/folderService');

async function generateKdpCoverController(req, res, next) {
  try {
    // Require auth; middleware attaches req.user
    const userId = req.user && (req.user.id || req.user._id);
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Ensure per-user ImageKit folder path and pass to service
    let imageKitFolder = null;
    const logicalFolderPath = 'cover-photos';
    if (process.env.USE_IMAGEKIT === 'true') {
      const userSub = buildUserSubfolderPath({ id: userId }, logicalFolderPath);
      imageKitFolder = await ensureFolderPath(userSub); // '/u_<id>/cover-photos'
    }

    const result = await generateKdpCover(req.body, { imageKitFolder });

    // Best-effort persistence: append to user's 'cover-photos' generation doc
    try {
      const db = await connectToDatabase();
      await ensureIndexes(db);

      const folderName = 'cover-photos';
      const folderPath = logicalFolderPath; // persist logical path (under user root)
      // Prefer ImageKit URLs when available
      const imageKitUrls = Array.isArray(result.imageKitUrls) ? result.imageKitUrls : [];
      const imageUrls = (imageKitUrls.length ? imageKitUrls : (Array.isArray(result.savedFilePaths) ? result.savedFilePaths : []));
      const descriptions = result.coverPrompt ? [String(result.coverPrompt)] : [];

      const generationDoc = buildGenerationDoc({
        userId,
        folderName,
        folderPath,
        descriptions,
        imageUrls,
        generationType: 'cover'
      });

      const upsertRes = await upsertGenerationByUserAndFolder(db, generationDoc);
      console.log('[KDP COVER] Persisted generation document', {
        matched: upsertRes.matchedCount,
        modified: upsertRes.modifiedCount,
        upsertedId: upsertRes.upsertedId || null,
        userId: generationDoc.userId,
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
