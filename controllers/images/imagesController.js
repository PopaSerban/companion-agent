// controllers/images/imagesController.js
const { listAllUserImages, moveImage: moveImageService, addTags: addTagsService, removeTags: removeTagsService } = require('../../services/imagekit/imagesService');
const { addUserTags } = require('../../services/supabase/userTagsService');

async function listAllImages(req, res, next) {
  try {
    const user = req.user;
    if (!user) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const { path } = req.query;
    const images = await listAllUserImages(user, path);
    res.json(images);
  } catch (err) {
    next(err);
  }
}

async function moveImage(req, res, next) {
  try {
    const { fileId, destinationPath } = req.body;
    if (!fileId || !destinationPath) {
      return res.status(400).json({ error: 'File ID and destination path are required.' });
    }

    await moveImageService(fileId, destinationPath);

    res.status(200).json({ message: 'Image moved successfully.' });
  } catch (err) {
    next(err);
  }
}

async function addTags(req, res, next) {
  try {
    const { fileId, tags } = req.body;
    if (!fileId || !Array.isArray(tags) || tags.length === 0) {
      return res.status(400).json({ error: 'File ID and an array of tags are required.' });
    }

    const user = req.user;
    if (!user || !user.id) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Add tags to ImageKit image
    const updatedFile = await addTagsService(fileId, tags);
    
    // Add tags to user's tags array in Supabase (only if not already present)
    await addUserTags(user.id, tags);

    // Return normalized response matching listAllImages format
    res.json({
      fileId: updatedFile.fileId,
      name: updatedFile.name,
      url: updatedFile.url,
      thumbnail: updatedFile.thumbnail,
      tags: updatedFile.tags || [],
      createdAt: updatedFile.createdAt,
      filePath: updatedFile.filePath
    });
  } catch (err) {
    next(err);
  }
}

async function removeTags(req, res, next) {
  try {
    const { fileId, tags } = req.body;
    if (!fileId || !Array.isArray(tags) || tags.length === 0) {
      return res.status(400).json({ error: 'File ID and an array of tags to remove are required.' });
    }

    const updatedFile = await removeTagsService(fileId, tags);
    res.json(updatedFile);
  } catch (err) {
    next(err);
  }
}

module.exports = { listAllImages, moveImage, addTags, removeTags };
