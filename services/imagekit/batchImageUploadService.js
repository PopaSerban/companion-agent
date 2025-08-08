/**
 * Batch Image Upload Service for ImageKit
 * Handles uploading upscaled images to ImageKit cloud storage
 */

const fs = require('fs').promises;
const path = require('path');
const imagekitService = require('./imagekitService').default;

/**
 * Upload an image buffer directly to ImageKit
 * @param {Buffer} imageBuffer - The image data as a buffer
 * @param {string} fileName - Name to give the file in ImageKit
 * @param {string} folderName - Name of the folder in ImageKit
 * @returns {Promise<object>} - Uploaded file details
 */
async function uploadImageBuffer(imageBuffer, fileName, folderName) {
  try {
    // Check if folder exists, create if it doesn't
    const folderExists = await imagekitService.checkFolderExists(folderName);
    if (!folderExists) {
      await imagekitService.createFolder(folderName);
      console.log(`Created folder: ${folderName} in ImageKit`);
    }
    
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
      folder: folderName,
      useUniqueFileName: true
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
 * @param {string} folderName - Name of the folder in ImageKit
 * @param {string} fileName - Name to give the file
 * @param {boolean} saveLocally - Not used, kept for backward compatibility
 * @returns {Promise<object>} - Upload result with ImageKit URL
 */
async function saveAndUploadImage(imageBuffer, folderName, fileName) {
  try {    
    // Upload to ImageKit
    const uploadResult = await uploadImageBuffer(imageBuffer, fileName, folderName);
    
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
