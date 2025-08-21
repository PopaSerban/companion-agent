// controllers/storage/listFoldersController.js
const { getUserRootFolderName, listImmediateSubfolders, listImmediateSubfoldersAt } = require('../../services/imagekit/folderService');

const USE_IMAGEKIT = process.env.USE_IMAGEKIT === 'true' || false;

async function listUserFoldersController(req, res, next) {
  try {
    const userId = req.user && (req.user.id || req.user._id);
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    if (!USE_IMAGEKIT) {
      const root = getUserRootFolderName({ id: userId });
      return res.json({ root, batch: [], coverPhotos: [], aPlusContent: [], warning: 'ImageKit disabled' });
    }

    const user = { id: userId };
    const root = getUserRootFolderName(user);
    let batch = [];
    let coverPhotos = [];
    let aPlusContent = [];
    try { batch = await listImmediateSubfoldersAt(user, 'batch'); } catch (_) { batch = []; }
    try { coverPhotos = await listImmediateSubfoldersAt(user, 'cover-photos'); } catch (_) { coverPhotos = []; }
    try { aPlusContent = await listImmediateSubfoldersAt(user, 'a-plus-content'); } catch (_) { aPlusContent = []; }
    return res.json({ root, batch, coverPhotos, aPlusContent });
  } catch (err) {
    next(err);
  }
}

module.exports = { listUserFoldersController };
