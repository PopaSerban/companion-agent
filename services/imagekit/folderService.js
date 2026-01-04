/**
 * ImageKit Folder Orchestrator
 * Ensures per-user root folders and nested subfolders exist, and lists subfolders.
 */

const ImageKit = require('imagekit');
const { getProfileById } = require('../supabase/usersService');
const supabase = require('../supabase/supabaseClient');
const USE_IMAGEKIT = process.env.USE_IMAGEKIT === 'true';
let imagekit = null;
if (USE_IMAGEKIT) {
  imagekit = new ImageKit({
    publicKey: process.env.IMAGEKIT_PUBLIC_KEY,
    privateKey: process.env.IMAGEKIT_PRIVATE_KEY,
    urlEndpoint: process.env.IMAGEKIT_URL_ENDPOINT,
  });
}

// Sanitize a single path segment for ImageKit folder naming
function sanitizeSegment(seg) {
  if (!seg || typeof seg !== 'string') return '';
  return seg
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-_]/gi, '_') // only allow letters, digits, dash, underscore
    .replace(/_+/g, '_') // collapse multiple underscores
    .replace(/^_+|_+$/g, ''); // trim underscores
}

function getUserRootFolderName(user) {
  const id = user && (user.id || user._id || user.sub || user.userId);
  if (!id) throw new Error('getUserRootFolderName: missing user id');
  return `u_${String(id)}`;
}

function toSegments(input) {
  if (Array.isArray(input)) return input.filter(Boolean).map(sanitizeSegment).filter(Boolean);
  const str = String(input || '');
  return str
    .split('/')
    .map(sanitizeSegment)
    .filter(Boolean);
}

async function folderExists(parentPath, name) {
  if (!imagekit) throw new Error('ImageKit is disabled or not configured');
  // parentPath expected like '/' or '/u_xxx' or '/u_xxx/batch'
  // We search within parentPath for a folder with given name
  // Note: listFiles API returns up to 10000 results; we limit via searchQuery and path
  const path = parentPath === '/' ? '/' : `/${toSegments(parentPath).join('/')}`;
  const searchQuery = `type="folder" AND name="${name}"`;
  const results = await imagekit.listFiles({ path, searchQuery });
  return Array.isArray(results) && results.length > 0;
}

async function ensureFolder(parentPath, name) {
  if (!imagekit) throw new Error('ImageKit is disabled or not configured');
  const exists = await folderExists(parentPath, name);
  if (exists) return;
  await imagekit.createFolder({ folderName: name, parentFolderPath: parentPath });
}

/**
 * Ensure a nested folder path exists by creating each segment if missing.
 * @param {string[]|string} segmentsOrPath - array of segments or '/a/b/c' like string (without leading slash also ok)
 * @returns {Promise<string>} Absolute ImageKit folder path (leading slash)
 */
async function ensureFolderPath(segmentsOrPath) {
  if (!imagekit) throw new Error('ImageKit is disabled or not configured');
  const segs = toSegments(segmentsOrPath);
  if (segs.length === 0) return '/';
  let parent = '/';
  for (const seg of segs) {
    await ensureFolder(parent, seg);
    parent = parent === '/' ? `/${seg}` : `${parent}/${seg}`;
  }
  return parent;
}

/** Convenience wrapper for string paths */
async function ensureFolderPathFromString(pathStr) {
  return ensureFolderPath(pathStr);
}

function buildUserSubfolderPath(user, subPath) {
  const root = getUserRootFolderName(user);
  const subSegs = toSegments(subPath);
  const fullSegs = [root, ...subSegs];
  return fullSegs.join('/');
}

async function ensureUserFolderPath(user, segmentsOrPath) {
  if (!user || !user.id) throw new Error('A valid user object is required.');

  const userRoot = getUserRootFolderName(user);
  const originalSegs = toSegments(segmentsOrPath);
  const fullPathSegs = [userRoot, ...originalSegs];

  // First, ensure the folder exists in ImageKit
  const absolutePath = await ensureFolderPath(fullPathSegs);

  // Now, update the folder tree in Supabase
  const tree = await getFolderTree(user);

  let currentLevel = tree;
  for (const seg of originalSegs) {
    if (!currentLevel[seg]) {
      currentLevel[seg] = {};
    }
    currentLevel = currentLevel[seg];
  }

  await updateFolderTree(user.id, tree);

  return absolutePath;
}

async function ensureUserRootFolder(user) {
  if (!imagekit) throw new Error('ImageKit is disabled or not configured');
  const root = getUserRootFolderName(user);
  await ensureFolderPath([root]);
  return `/${root}`;
}

/**
 * List immediate child folders under the user's root.
 * @param {object} user - object containing id/_id
 * @returns {Promise<string[]>} names of immediate subfolders
 */
async function listImmediateSubfolders(user) {
  if (!imagekit) throw new Error('ImageKit is disabled or not configured');
  const root = getUserRootFolderName(user);
  const path = `/${root}`;
  const searchQuery = 'type="folder"';

  const results = await imagekit.listFiles({ path, searchQuery });

  const names = Array.isArray(results)
    ? results
        .filter(item => item && item.filePath !== path) // Exclude the root folder itself
        .map((item) => item.name)
        .filter((v, i, a) => a.indexOf(v) === i) // Deduplicate names
    : [];
  return names;
}

/**
 * List immediate child folders under a subpath of the user's root (e.g., 'batch').
 * @param {object} user - object containing id/_id
 * @param {string} subPath - e.g., 'batch' or 'batch/foo'
 * @returns {Promise<string[]>} names of immediate subfolders under the subPath
 */
async function listImmediateSubfoldersAt(user, subPath) {
  if (!imagekit) throw new Error('ImageKit is disabled or not configured');
  const root = getUserRootFolderName(user);
  const segs = toSegments(subPath);
  const fullPath = `/${[root, ...segs].join('/')}`;
  const searchQuery = 'type="folder"';
  const results = await imagekit.listFiles({ path: fullPath, searchQuery });
  const names = Array.isArray(results)
    ? results
        .map((item) => item && item.name)
        .filter((n) => typeof n === 'string')
        .filter((v, i, a) => a.indexOf(v) === i)
    : [];
  return names;
}

/**
 * List immediate files under a subpath of the user's root (e.g., 'batch/my-project').
 * @param {object} user - object containing id/_id
 * @param {string} subPath - e.g., 'batch' or 'batch/foo'
 * @returns {Promise<Array<{filePath:string}>>} Each item's filePath is the absolute ImageKit URL.
 */
async function listFilesAt(user, subPath) {
  if (!imagekit) throw new Error('ImageKit is disabled or not configured');
  const root = getUserRootFolderName(user);
  const segs = toSegments(subPath);
  const fullPath = `/${[root, ...segs].join('/')}`;
  const searchQuery = 'type="file"';
  const results = await imagekit.listFiles({ path: fullPath, searchQuery });
  return Array.isArray(results)
    ? results.map((item) => ({
        // Send only one field as requested: filePath holds the absolute URL
        filePath: item?.url || null,
      }))
    : [];
}

/**
 * Delete a user-relative folder in ImageKit. Protect root and main top-level folders.
 * @param {object} user - object containing id/_id
 * @param {string} subPath - e.g., 'batch/my-project' (relative to user's root)
 * @returns {Promise<void>}
 */
async function deleteUserFolderAt(user, subPath) {
  if (!imagekit) throw new Error('ImageKit is disabled or not configured');

  const segs = toSegments(subPath);
  if (segs.length === 0) throw new Error('Invalid folder path');

  // Update the folder tree in Supabase first
  const tree = await getFolderTree(user);
  let currentLevel = tree;
  for (let i = 0; i < segs.length - 1; i++) {
    currentLevel = currentLevel[segs[i]];
    if (!currentLevel) {
      // Path doesn't exist in the tree, so nothing to delete
      return;
    }
  }
  delete currentLevel[segs[segs.length - 1]];
  await updateFolderTree(user.id, tree);

  // Then delete from ImageKit
  const root = getUserRootFolderName(user);
  const fullPath = `/${[root, ...segs].join('/')}`;
  await imagekit.deleteFolder(fullPath);
}

/**
 * Delete a file by name within a user-relative folder in ImageKit.
 * @param {object} user - object containing id/_id
 * @param {string} subPath - e.g., 'batch/my-project' (relative to user's root)
 * @param {string} fileName - e.g., 'image_1.png'
 * @returns {Promise<{deleted:boolean,fileId?:string,filePath?:string}>}
 */
function buildTreeFromFlatList(flatList, rootPath) {
  const tree = {};
  const lookup = {};

  // Initialize all folders in the lookup
  flatList.forEach(folder => {
    if (!folder || !folder.filePath) return; // Guard against invalid folder objects
    const relativePath = folder.filePath.substring(rootPath.length + 1);
    const parts = relativePath.split('/');
    let currentLevel = tree;
    for (const part of parts) {
      if (!currentLevel[part]) {
        currentLevel[part] = {};
      }
      currentLevel = currentLevel[part];
    }
  });

  return tree;
}

async function getOrBuildFolderTree(user) {
  if (!user || !user.id) throw new Error('A valid user object is required.');

  // 1. Try to get the tree from Supabase
  const existingTree = await getFolderTree(user);
  if (Object.keys(existingTree).length > 0) {
    return existingTree;
  }

  // 2. If not present, build it from ImageKit
  const allFolders = await recursivelyListAllFolders(user);
  const rootPath = `/${getUserRootFolderName(user)}`;
  const newTree = buildTreeFromFlatList(allFolders, rootPath);

  // 3. Save it back to Supabase for next time
  await updateFolderTree(user.id, newTree);

  return newTree;
}

async function recursivelyListAllFolders(user) {
  if (!imagekit) throw new Error('ImageKit is disabled or not configured');

  const rootPath = `/${getUserRootFolderName(user)}`;
  const allFolders = [];
  const foldersToProcess = [rootPath];

  while (foldersToProcess.length > 0) {
    const currentPath = foldersToProcess.pop();
    // Find all folders within the current path
    const results = await imagekit.listFiles({ path: currentPath, searchQuery: 'type="folder"' });

    for (const item of results) {
      if (item.filePath === currentPath) continue; // Skip the current folder itself
      allFolders.push(item);
      foldersToProcess.push(item.filePath);
    }
  }

  return allFolders;
}

async function deleteUserFileAt(user, subPath, fileName) {
  if (!imagekit) throw new Error('ImageKit is disabled or not configured');
  if (!fileName || typeof fileName !== 'string') throw new Error('Invalid file name');
  const root = getUserRootFolderName(user);
  const segs = toSegments(subPath);
  const fullPath = `/${[root, ...segs].join('/')}`;
  const searchQuery = `type="file" AND name="${fileName}"`;
  const results = await imagekit.listFiles({ path: fullPath, searchQuery });
  const match = Array.isArray(results) ? results.find((r) => r && r.name === fileName) : null;
  if (!match || !match.fileId) {
    throw new Error('File not found');
  }
  await imagekit.deleteFile(match.fileId);
  return { deleted: true, fileId: match.fileId, filePath: match.filePath };
}

async function getFolderTree(user) {
  if (!user || !user.id) throw new Error('A valid user object is required.');
  const profile = await getProfileById(user.id);
  return profile ? profile.folder_tree || {} : {};
}

async function updateFolderTree(userId, newTree) {
  if (!userId || !newTree) throw new Error('User ID and a folder tree are required.');

  const { data, error } = await supabase.functions.invoke('update-folder-tree', {
    body: { userId, folderTree: newTree },
  });

  if (error) {
    console.error('[updateFolderTree] Error invoking function:', error);
    throw new Error(`Failed to update folder tree: ${error.message}`);
  }

  return data;
}

module.exports = {
  getFolderTree,
  updateFolderTree,
  sanitizeSegment,
  getUserRootFolderName,
  ensureFolderPath,
  ensureFolderPathFromString,
  buildUserSubfolderPath,
  ensureUserRootFolder,
  ensureUserFolderPath,
  listImmediateSubfolders,
  listImmediateSubfoldersAt,
  listFilesAt,
  deleteUserFolderAt,
  deleteUserFileAt,
  recursivelyListAllFolders,
  getOrBuildFolderTree,
};
