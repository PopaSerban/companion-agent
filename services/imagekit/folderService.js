/**
 * ImageKit Folder Orchestrator
 * Ensures per-user root folders and nested subfolders exist. The gallery is in src/gallery.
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

module.exports = { sanitizeSegment, getUserRootFolderName, ensureFolderPath };
