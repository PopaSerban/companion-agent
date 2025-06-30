# ImageKit Service

This service provides integration with ImageKit for image storage and management.

## Features

- Connect to ImageKit using credentials from environment variables
- Check if a folder exists in ImageKit
- Create a folder in ImageKit
- Upload a file to ImageKit
- Upload an entire directory to ImageKit
- List files in a folder
- Batch image generation with direct upload to ImageKit
- Support for both local storage and ImageKit cloud storage

## Setup

1. Make sure you have the ImageKit SDK installed:
   ```
   npm install imagekit --save
   ```

2. Add your ImageKit credentials to your `.env` file:
   ```
   IMAGEKIT_PUBLIC_KEY="your-imagekit-public-key"
   IMAGEKIT_PRIVATE_KEY="your-imagekit-private-key"
   IMAGEKIT_URL_ENDPOINT="your-imagekit-url-endpoint"
   IMAGEKIT_ID="your-imagekit-id"
   ```

## Usage

```javascript
const imagekitService = require('./services/imagekit/imagekitService');

// Check if a folder exists
const folderExists = await imagekitService.checkFolderExists('folderName');

// Create a folder
await imagekitService.createFolder('folderName');

// Upload a file
const uploadResult = await imagekitService.uploadFile('/path/to/file.jpg', 'filename.jpg', 'folderName');

// Upload all files in a directory
const uploadResults = await imagekitService.uploadDirectory('/path/to/directory', 'folderName');

// Get all files in a folder
const files = await imagekitService.getFilesInFolder('folderName');
```

## Testing

You can run the test script to verify the functionality:

```
node services/imagekit/testImageKit.js
```

This will:
1. Check if the test folder "serban" exists
2. Create it if it doesn't exist
3. Upload images from a test directory
4. List all files in the folder
