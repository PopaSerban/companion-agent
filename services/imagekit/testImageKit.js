/**
 * Test script for ImageKit service
 * This script demonstrates how to use the ImageKit service to:
 * 1. Check if a folder exists
 * 2. Create a folder if it doesn't exist
 * 3. Upload images to the folder
 */

require('dotenv').config();
const path = require('path');
const imagekitService = require('./imagekitService');
const PATHS = require('../../config/paths');

// Test folder name (as requested, we'll use "serban" as the test folder)
const TEST_FOLDER_NAME = 'serban';

// Path to a directory containing images to upload (uses cache-based paths)
// Replace this with an actual path to a directory with images if needed
const TEST_IMAGES_DIR = PATHS.COVER_PHOTOS;

async function runTest() {
  try {
    console.log('ImageKit Service Test');
    console.log('====================');
    
    // 1. Check if the test folder exists
    console.log(`Checking if folder "${TEST_FOLDER_NAME}" exists...`);
    const folderExists = await imagekitService.checkFolderExists(TEST_FOLDER_NAME);
    console.log(`Folder "${TEST_FOLDER_NAME}" exists: ${folderExists}`);
    
    // 2. Create the folder if it doesn't exist
    if (!folderExists) {
      console.log(`Creating folder "${TEST_FOLDER_NAME}"...`);
      await imagekitService.createFolder(TEST_FOLDER_NAME);
      console.log(`Folder "${TEST_FOLDER_NAME}" created successfully!`);
    }
    
    // 3. Upload images to the folder
    console.log(`Uploading images from ${TEST_IMAGES_DIR} to "${TEST_FOLDER_NAME}" folder...`);
    const uploadResults = await imagekitService.uploadDirectory(TEST_IMAGES_DIR, TEST_FOLDER_NAME);
    console.log(`Successfully uploaded ${uploadResults.length} images:`);
    
    // Display information about uploaded images
    uploadResults.forEach((result, index) => {
      console.log(`${index + 1}. ${result.name} - ${result.url}`);
    });
    
    // 4. List all files in the folder
    console.log(`\nListing all files in "${TEST_FOLDER_NAME}" folder:`);
    const files = await imagekitService.getFilesInFolder(TEST_FOLDER_NAME);
    console.log(`Found ${files.length} files in the folder:`);
    
    files.forEach((file, index) => {
      console.log(`${index + 1}. ${file.name} - ${file.url}`);
    });
    
  } catch (error) {
    console.error('Error running ImageKit test:', error);
  }
}

// Run the test
runTest();
