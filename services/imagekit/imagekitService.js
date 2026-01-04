/**
 * ImageKit Service
 * Handles image upload operations to ImageKit cloud storage
 */

const ImageKit = require('imagekit');
const { readFileSync, readdirSync, statSync } = require('fs');
const { extname, join } = require('path');

// Initialize ImageKit with credentials from environment variables
const imagekit = new ImageKit({
  publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
  privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
  urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT
});

/**
 * Check if a folder exists in ImageKit
 * @param {string} folderName - Name of the folder to check
 * @returns {Promise<boolean>} - True if folder exists, false otherwise
 */
async function checkFolderExists(folderName) {
  try {
    // List all folders at the root level
    const folders = await imagekit.listFiles({
      path: '/',
      searchQuery: `type="folder" AND name="${folderName}"`
    });
    
    return folders.length > 0;
  } catch (error) {
    console.error('Error checking if folder exists:', error);
    throw error;
  }
}

/**
 * Create a folder in ImageKit
 * @param {string} folderName - Name of the folder to create
 * @returns {Promise<object>} - Created folder details
 */
async function createFolder(folderName) {
  try {
    const folder = await imagekit.createFolder({
      folderName,
      parentFolderPath: '/'
    });
    
    return folder;
  } catch (error) {
    console.error('Error creating folder:', error);
    throw error;
  }
}

/**
 * Upload a file to ImageKit
 * @param {string} filePath - Path to the file to upload
 * @param {string} fileName - Name to give the file in ImageKit
 * @param {string} folderPath - Path to the folder in ImageKit
 * @param {string[]} [tags=[]] - Optional tags for the image
 * @returns {Promise<object>} - Uploaded file details
 */
async function uploadFile(filePath, fileName, folderPath, tags = []) {
  try {
    const fileBuffer = readFileSync(filePath);
    const fileExtension = extname(filePath).substring(1);
    
    const uploadResponse = await imagekit.upload({
      file: fileBuffer,
      fileName: fileName,
      folder: folderPath,
      useUniqueFileName: true,
      tags: tags
    });
    
    return uploadResponse;
  } catch (error) {
    console.error('Error uploading file:', error);
    throw error;
  }
}

/**
 * Upload multiple files from a directory to ImageKit
 * @param {string} directoryPath - Path to the directory containing files to upload
 * @param {string} folderName - Name of the folder in ImageKit to upload to
 * @returns {Promise<Array>} - Array of uploaded file details
 */
async function uploadDirectory(directoryPath, folderName) {
  try {
    // Check if folder exists, create if it doesn't
    const folderExists = await checkFolderExists(folderName);
    if (!folderExists) {
      await createFolder(folderName);
      console.log(`Created folder: ${folderName}`);
    }
    
    // Get all files in the directory
    const files = readdirSync(directoryPath);
    const uploadPromises = [];
    
    // Upload each file
    for (const file of files) {
      const filePath = join(directoryPath, file);
      
      // Skip directories
      if (statSync(filePath).isDirectory()) {
        continue;
      }
      
      uploadPromises.push(uploadFile(filePath, file, folderName));
    }
    
    const uploadResults = await Promise.all(uploadPromises);
    return uploadResults;
  } catch (error) {
    console.error('Error uploading directory:', error);
    throw error;
  }
}

/**
 * Get all files in a folder
 * @param {string} folderName - Name of the folder to get files from
 * @returns {Promise<Array>} - Array of file details
 */
async function getFilesInFolder(folderName) {
  try {
    const files = await imagekit.listFiles({
      path: `/${folderName}`
    });
    
    return files;
  } catch (error) {
    console.error('Error getting files in folder:', error);
    throw error;
  }
}

module.exports = {
  checkFolderExists,
  createFolder,
  uploadFile,
  uploadDirectory,
  getFilesInFolder
};
