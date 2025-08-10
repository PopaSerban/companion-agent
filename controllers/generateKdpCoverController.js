// Controller for /generate-kdp-cover endpoint
const { generateKdpCover } = require('../services/kdp/generateKdpCoverService');
const { verifyToken } = require('../utils/jwt');
const { connectToDatabase } = require('../services/mongoDb/mongoClient');
const { ensureIndexes, buildGenerationDoc, upsertGenerationByUserAndFolder } = require('../services/mongoDb/generationsService');

async function generateKdpCoverController(req, res, next) {
  try {
    // Optional: extract userId from Bearer token for persistence mapping
    let userId = null;
    try {
      const authHeader = req.headers && req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const token = authHeader.slice(7);
        const payload = verifyToken(token);
        userId = payload && (payload.userId || payload.sub || payload.id) || null;
      }
    } catch (e) {
      // Non-blocking: continue without user mapping if token invalid
      console.warn('[KDP COVER] Failed to parse Bearer token for user mapping:', e.message);
    }

    const result = await generateKdpCover(req.body);

    // Best-effort persistence: append to user's 'cover-photos' generation doc
    try {
      const db = await connectToDatabase();
      await ensureIndexes(db);

      const folderName = 'cover-photos';
      const folderPath = 'cover-photos'; // consistent with batch using folder name as key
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
