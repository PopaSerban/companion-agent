// controllers/storage/deleteFolderController.js
const { getUserRootFolderName, deleteUserFolderAt } = require('../../services/imagekit/folderService');

const USE_IMAGEKIT = process.env.USE_IMAGEKIT === 'true' || false;

async function deleteUserFolderController(req, res, next) {
  try {
    const userId = req.user && (req.user.id || req.user._id);
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const subPathRaw = ((req.body && (req.body.path || req.body.folder)) || '').trim();
    if (!subPathRaw) {
      return res.status(400).json({ error: 'Missing required body parameter: path' });
    }

    const user = { id: userId };
    const root = getUserRootFolderName(user);

    if (!USE_IMAGEKIT) {
      return res.status(200).json({ root, subPath: subPathRaw, deleted: false, warning: 'ImageKit disabled' });
    }

    try {
      await deleteUserFolderAt(user, subPathRaw);
      return res.json({ root, subPath: subPathRaw, deleted: true });
    } catch (err) {
      // If the error indicates a protected top-level folder, respond 403
      if (typeof err?.message === 'string' && err.message.startsWith('Cannot delete protected top-level folder')) {
        return res.status(403).json({ error: err.message, root, subPath: subPathRaw });
      }
      // Otherwise, bubble up to error middleware
      throw err;
    }
  } catch (err) {
    next(err);
  }
}

module.exports = { deleteUserFolderController };
