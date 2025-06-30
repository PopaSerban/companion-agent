/**
 * Test script for batch image generation with ImageKit integration
 * 
 * This script demonstrates how to use the batch image generation controller
 * with ImageKit integration enabled.
 */

require('dotenv').config();
const path = require('path');
const { generateBatchImagesController } = require('../../controllers/generateBatchImagesController');

// Mock Express request and response objects
const mockRequest = {
  id: 'test-request-id',
  body: {
    description: 'A series of simple coloring book images of animals for children',
    folder: 'test-batch-upload',
    count: 2, // Small count for testing
    category: 0 // Kids category
  }
};

const mockResponse = {
  status: function(code) {
    console.log(`Response status: ${code}`);
    return this;
  },
  json: function(data) {
    console.log('Response data:');
    console.log(JSON.stringify(data, null, 2));
    return this;
  }
};

const mockNext = (error) => {
  console.error('Error in controller:', error);
};

// Ensure ImageKit integration is enabled
if (process.env.USE_IMAGEKIT !== 'true') {
  console.log('Setting USE_IMAGEKIT=true for this test');
  process.env.USE_IMAGEKIT = 'true';
}

// Run the test
async function runTest() {
  console.log('Starting batch image generation test with ImageKit integration...');
  console.log(`USE_IMAGEKIT=${process.env.USE_IMAGEKIT}, SAVE_LOCALLY=${process.env.SAVE_LOCALLY}`);
  
  try {
    await generateBatchImagesController(mockRequest, mockResponse, mockNext);
    console.log('Test completed successfully');
  } catch (error) {
    console.error('Test failed:', error);
  }
}

// Execute the test
runTest().catch(console.error);
