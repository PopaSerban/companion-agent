require('dotenv').config();
const ImageKit = require('imagekit');

// Initialize ImageKit directly
const imagekit = new ImageKit({
  publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
  privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
  urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT,
});

// The ID of the user you mentioned
const userId = 'fd92f360-7a4c-4ce1-9868-b73a32928785';
const rootFolderName = `u_${userId}`;
const rootPath = `/${rootFolderName}`;

async function debugScan() {
  console.log(`Starting debug scan for root path: ${rootPath}`);
  
  const allFiles = [];
  const allFolderPaths = new Set();
  allFolderPaths.add(rootPath);

  const foldersToProcess = [rootPath];

  while (foldersToProcess.length > 0) {
    const currentPath = foldersToProcess.pop();
    console.log(`\n--- Scanning folder: ${currentPath} ---`);
    allFolderPaths.add(currentPath);

    try {
      // Using the exact same query as the service
      const results = await imagekit.listFiles({ 
        path: currentPath, 
        searchQuery: 'type="file" OR type="folder"' 
      });

      console.log(`Found ${results.length} items in ${currentPath}`);

      for (const item of results) {
        if (!item || !item.filePath) continue;

        console.log(`  - Item: ${item.name} | Type: ${item.type} | Path: ${item.filePath}`);

        if (item.type === 'file') {
          allFiles.push(item);
        } else if (item.type === 'folder' && item.filePath !== currentPath) {
          console.log(`    -> Queuing subfolder: ${item.filePath}`);
          allFolderPaths.add(item.filePath);
          foldersToProcess.push(item.filePath);
        }
      }
    } catch (err) {
      console.error(`Error scanning ${currentPath}:`, err.message);
    }
  }

  console.log('\n--- Summary ---');
  console.log('All Folders found:', Array.from(allFolderPaths));
  console.log('All Files found:', allFiles.map(f => f.filePath));
}

debugScan();
