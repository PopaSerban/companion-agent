// services/imagekit/imagesService.js
const ImageKit = require('imagekit');
const { getUserRootFolderName } = require('./folderService');

const USE_IMAGEKIT = process.env.USE_IMAGEKIT === 'true';
let imagekit = null;
if (USE_IMAGEKIT) {
  imagekit = new ImageKit({
    publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
    privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
    urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT,
  });
}

/**
 * Lists all images for a user, sorted by the folder they were generated in.
 * @param {object} user - The user object.
 * @returns {Promise<object>} An object where keys are folder paths and values are arrays of image files.
 */
async function listAllUserImages(user, folderPath = null) {
  if (!imagekit) throw new Error('ImageKit is disabled or not configured');

  const rootFolderName = getUserRootFolderName(user);
  const rootPath = `/${rootFolderName}`;
  
  // If a specific folder path is provided, ensure it starts with the user's root
  let targetPath = rootPath;
  if (folderPath) {
    const cleanPath = folderPath.startsWith('/') ? folderPath : `/${folderPath}`;
    
    // Check if it's already an absolute path starting with root
    if (!cleanPath.startsWith(rootPath)) {
        // Prepend root if it's relative
        targetPath = `${rootPath}${cleanPath}`;
    } else {
        targetPath = cleanPath;
    }
  }

  const allFiles = [];

  if (folderPath) {
    // List images from specific folder (non-recursive)
    const results = await imagekit.listFiles({ 
        path: targetPath, 
        searchQuery: 'type="file"' 
    });
    
    if (Array.isArray(results)) {
        allFiles.push(...results);
    }
  } else {
    // Recursive logic for all images
    const foldersToProcess = [rootPath];
    while (foldersToProcess.length > 0) {
        const currentPath = foldersToProcess.pop();
        const results = await imagekit.listFiles({ path: currentPath, searchQuery: 'type="file" OR type="folder"' });

        for (const item of results) {
        if (item.type === 'file') {
            allFiles.push(item);
        } else if (item.type === 'folder' && item.filePath !== currentPath) {
            foldersToProcess.push(item.filePath);
        }
        }
    }
  }

  if (folderPath) {
    // Return flat list for specific folder
    return allFiles.map(file => ({
      fileId: file.fileId,
      name: file.name,
      url: file.url,
      thumbnail: file.thumbnail,
      tags: file.tags || [],
      createdAt: file.createdAt,
      filePath: file.filePath
    }));
  }

  // Return grouped object for all images (backward compatibility)
  const imagesByFolder = {};

  for (const file of allFiles) {
    const folderPath = file.filePath.substring(0, file.filePath.lastIndexOf('/'));
    if (!imagesByFolder[folderPath]) {
      imagesByFolder[folderPath] = [];
    }
    imagesByFolder[folderPath].push({
      fileId: file.fileId,
      name: file.name,
      url: file.url,
      thumbnail: file.thumbnail,
      tags: file.tags || [],
      createdAt: file.createdAt,
    });
  }

  return imagesByFolder;
}

/**
 * Moves an image to a new folder.
 * @param {string} fileId - The ID of the file to move.
 * @param {string} destinationPath - The absolute path of the destination folder.
 * @returns {Promise<void>}
 */
async function moveImage(fileId, destinationPath) {
  if (!imagekit) throw new Error('ImageKit is disabled or not configured');
  if (!fileId || !destinationPath) {
    throw new Error('File ID and destination path are required.');
  }

  // Get the file details to retrieve the actual filePath
  const fileDetails = await imagekit.getFileDetails(fileId);
  if (!fileDetails || !fileDetails.filePath) {
    throw new Error(`No file found with fileId: ${fileId}`);
  }

  await imagekit.moveFile({
    sourceFilePath: fileDetails.filePath,
    destinationPath: destinationPath,
  });
}

/**
 * Adds tags to an image.
 * @param {string} fileId - The ID of the file.
 * @param {string[]} tags - An array of tags to add.
 * @returns {Promise<object>} The updated file details.
 */
async function addTags(fileId, tags) {
  if (!imagekit) throw new Error('ImageKit is disabled or not configured');
  if (!fileId || !Array.isArray(tags) || tags.length === 0) {
    throw new Error('File ID and an array of tags are required.');
  }

  const fileDetails = await imagekit.getFileDetails(fileId);
  const currentTags = fileDetails.tags || [];
  const newTags = [...new Set([...currentTags, ...tags])];

  return await imagekit.updateFileDetails(fileId, {
    tags: newTags,
  });
}

/**
 * Removes tags from an image.
 * @param {string} fileId - The ID of the file.
 * @param {string[]} tagsToRemove - An array of tags to remove.
 * @returns {Promise<object>} The updated file details.
 */
async function removeTags(fileId, tagsToRemove) {
  if (!imagekit) throw new Error('ImageKit is disabled or not configured');
  if (!fileId || !Array.isArray(tagsToRemove) || tagsToRemove.length === 0) {
    throw new Error('File ID and an array of tags to remove are required.');
  }

  const fileDetails = await imagekit.getFileDetails(fileId);
  const currentTags = fileDetails.tags || [];
  const newTags = currentTags.filter(tag => !tagsToRemove.includes(tag));

  return await imagekit.updateFileDetails(fileId, {
    tags: newTags,
  });
}

module.exports = { listAllUserImages, moveImage, addTags, removeTags };
