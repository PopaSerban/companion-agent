// controllers/storage/deleteFileController.js
const { getUserRootFolderName, deleteUserFileAt } = require('../../services/imagekit/folderService');

const USE_IMAGEKIT = process.env.USE_IMAGEKIT === 'true' || false;

async function deleteUserFileController(req, res, next) {
  try {
    const userId = req.user && (req.user.id || req.user._id);
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const subPathRaw = ((req.body && (req.body.path || req.body.folder)) || '').trim();
    const fileNameRaw = ((req.body && (req.body.fileName || req.body.name)) || '').trim();
    if (!subPathRaw || !fileNameRaw) {
      return res.status(400).json({ error: 'Missing required body parameters: path and fileName' });
    }

    const user = { id: userId };
    const root = getUserRootFolderName(user);

    if (!USE_IMAGEKIT) {
      return res.status(200).json({ root, subPath: subPathRaw, fileName: fileNameRaw, deleted: false, warning: 'ImageKit disabled' });
    }

    try {
      const resDel = await deleteUserFileAt(user, subPathRaw, fileNameRaw);
      return res.json({ root, subPath: subPathRaw, fileName: fileNameRaw, ...resDel });
    } catch (err) {
      if (typeof err?.message === 'string' && err.message === 'File not found') {
        return res.status(404).json({ error: 'File not found', root, subPath: subPathRaw, fileName: fileNameRaw });
      }
      throw err;
    }
  } catch (err) {
    next(err);
  }
}

module.exports = { deleteUserFileController };
