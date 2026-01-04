require('dotenv').config();
const { listAllUserImages } = require('./services/imagekit/imagesService');

const userId = '01fca3a7-95d6-49d5-8e75-40c99db6d12e'; // ID from your previous error message
const user = { id: userId };

async function run() {
  console.log('Starting debug scan for user:', userId);
  try {
    const result = await listAllUserImages(user);
    console.log('Scan complete.');
    console.log('Folders found:', Object.keys(result));
    console.log('Full result structure:', JSON.stringify(result, null, 2));
  } catch (error) {
    console.error('Error during scan:', error);
  }
}

run();
