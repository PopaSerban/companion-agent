/**
 * ImageKit Folder Orchestrator
 * Ensures per-user root folders and nested subfolders exist, and lists subfolders.
 */

const ImageKit = require('imagekit');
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
  // Keep only immediate children: results under /root with one-level name
  // ImageKit returns items with 'name' and 'filePath'; folders have filePath like '/root/child'
  const names = Array.isArray(results)
    ? results
        .map((item) => item && item.name)
        .filter((n) => typeof n === 'string')
        .filter((v, i, a) => a.indexOf(v) === i)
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
  const root = getUserRootFolderName(user);
  const segs = toSegments(subPath);
  if (segs.length === 0) throw new Error('Invalid folder path');
  // Disallow deleting the protected top-level folders under the user root
  const protectedTop = ['a-plus-content', 'cover-photos', 'batch'];
  if (segs.length === 1 && protectedTop.includes(segs[0])) {
    throw new Error(`Cannot delete protected top-level folder: ${segs[0]}`);
  }
  const fullPath = `/${[root, ...segs].join('/')}`;
  // ImageKit handles recursive deletion of folder contents
  // SDK supports deleteFolder(folderPath)
  await imagekit.deleteFolder(fullPath);
}

/**
 * Delete a file by name within a user-relative folder in ImageKit.
 * @param {object} user - object containing id/_id
 * @param {string} subPath - e.g., 'batch/my-project' (relative to user's root)
 * @param {string} fileName - e.g., 'image_1.png'
 * @returns {Promise<{deleted:boolean,fileId?:string,filePath?:string}>}
 */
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

module.exports = {
  sanitizeSegment,
  getUserRootFolderName,
  ensureFolderPath,
  ensureFolderPathFromString,
  buildUserSubfolderPath,
  ensureUserRootFolder,
  listImmediateSubfolders,
  listImmediateSubfoldersAt,
  listFilesAt,
  deleteUserFolderAt,
  deleteUserFileAt,
};
