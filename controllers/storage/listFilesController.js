// controllers/storage/listFilesController.js
const { getUserRootFolderName, listFilesAt } = require('../../services/imagekit/folderService');

const USE_IMAGEKIT = process.env.USE_IMAGEKIT === 'true' || false;

async function listUserFilesAtController(req, res, next) {
  try {
    const userId = req.user && (req.user.id || req.user._id);
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const subPathRaw = ((req.body && (req.body.path || req.body.folder)) || '').trim();
    if (!subPathRaw) {
      return res.status(400).json({ error: 'Missing required body parameter: path' });
    }

    if (!USE_IMAGEKIT) {
      const root = getUserRootFolderName({ id: userId });
      return res.json({ root, subPath: subPathRaw, files: [], warning: 'ImageKit disabled' });
    }

    const user = { id: userId };
    const root = getUserRootFolderName(user);
    const files = await listFilesAt(user, subPathRaw);
    return res.json({ root, subPath: subPathRaw, files });
  } catch (err) {
    next(err);
  }
}

module.exports = { listUserFilesAtController };
