/**
 * Batch Image Upload Service for ImageKit
 * Handles uploading upscaled images to ImageKit cloud storage
 */

// Note: Do not import imagekitService here to avoid initializing ImageKit when not needed.

/**
 * Upload an image buffer directly to ImageKit
 * @param {Buffer} imageBuffer - The image data as a buffer
 * @param {string} fileName - Name to give the file in ImageKit
 * @param {string} folderPath - Absolute or relative folder path in ImageKit (e.g., '/u_<id>/batch/foo')
 * @param {string[]} [tags=[]] - Optional tags to add to the image
 * @returns {Promise<object>} - Uploaded file details
 */
async function uploadImageBuffer(imageBuffer, fileName, folderPath, tags = []) {
  try {
    // The caller is responsible for ensuring folder existence (via folderService)
    // Get the initialized ImageKit instance from the service
    const ImageKit = require('imagekit');
    const imagekit = new ImageKit({
      publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
      privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
      urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT
    });
    
    // Upload the image buffer directly
    const uploadResponse = await imagekit.upload({
      file: imageBuffer,
      fileName: fileName,
      folder: folderPath,
      useUniqueFileName: true,
      tags: tags
    });
    
    return {
      fileName,
      url: uploadResponse.url,
      thumbnailUrl: uploadResponse.thumbnailUrl,
      fileId: uploadResponse.fileId
    };
  } catch (error) {
    console.error('Error uploading image buffer to ImageKit:', error);
    throw error;
  }
}

/**
 * Upload an image buffer to ImageKit (simplified version)
 * @param {Buffer} imageBuffer - Image data as buffer
 * @param {string} folderPath - Absolute or relative folder path in ImageKit
 * @param {string} fileName - Name to give the file
 * @param {string[]} [tags=[]] - Optional tags to add to the image
 * @returns {Promise<object>} - Upload result with ImageKit URL
 */
async function saveAndUploadImage(imageBuffer, folderPath, fileName, tags = []) {
  try {    
    // Upload to ImageKit
    const uploadResult = await uploadImageBuffer(imageBuffer, fileName, folderPath, tags);
    
    return uploadResult;
  } catch (error) {
    console.error('Error in saveAndUploadImage:', error);
    throw error;
  }
}

module.exports = {
  uploadImageBuffer,
  saveAndUploadImage
};
