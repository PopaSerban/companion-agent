// services/mongoDb/generationsService.js
// Minimal generations persistence: folder info, descriptions, image URLs, timestamp

const { ObjectId } = require('mongodb');

function getGenerationsCollection(db) {
  return db.collection('generations');
}

function asObjectIdOrString(val) {
  if (!val) return null;
  try {
    // If 24-hex, cast to ObjectId; otherwise, keep as string
    return /^[a-fA-F0-9]{24}$/.test(String(val)) ? new ObjectId(String(val)) : String(val);
  } catch {
    return String(val);
  }
}

function normalizeStringArray(arr) {
  if (!Array.isArray(arr)) return [];
  return arr
    .map(v => (v == null ? '' : String(v)))
    .map(s => s.trim())
    .filter(Boolean);
}

function buildGenerationDoc({ userId, folderName, folderPath, descriptions, imageUrls }) {
  const doc = {
    userId: asObjectIdOrString(userId),
    folderName: folderName || '',
    folderPath: folderPath || '',
    descriptions: normalizeStringArray(descriptions),
    imageUrls: normalizeStringArray(imageUrls),
    createdAt: new Date()
  };
  return doc;
}

async function ensureIndexes(db) {
  const col = getGenerationsCollection(db);
  await col.createIndex({ userId: 1, createdAt: -1 });
  await col.createIndex({ userId: 1, folderPath: 1 }, { unique: true });
}

async function insertGeneration(db, generationDoc) {
  const col = getGenerationsCollection(db);
  return col.insertOne(generationDoc);
}

// Upsert by (userId, folderPath) so repeated runs for same folder/user overwrite instead of failing
async function upsertGenerationByUserAndFolder(db, generationDoc) {
  const col = getGenerationsCollection(db);
  const filter = {
    userId: asObjectIdOrString(generationDoc.userId),
    folderPath: generationDoc.folderPath || ''
  };
  const update = {
    $set: {
      userId: asObjectIdOrString(generationDoc.userId),
      folderName: generationDoc.folderName || '',
      folderPath: generationDoc.folderPath || '',
      descriptions: normalizeStringArray(generationDoc.descriptions),
      imageUrls: normalizeStringArray(generationDoc.imageUrls)
    },
    $setOnInsert: { createdAt: generationDoc.createdAt || new Date() }
  };
  return col.updateOne(filter, update, { upsert: true });
}

async function listGenerationsByUser(db, userId, { limit = 20, before } = {}) {
  const col = getGenerationsCollection(db);
  const query = { userId: asObjectIdOrString(userId) };
  if (before) query.createdAt = { $lt: new Date(before) };
  return col
    .find(query)
    .sort({ createdAt: -1 })
    .limit(Math.max(1, Math.min(100, limit)))
    .toArray();
}

async function getGenerationById(db, id) {
  const col = getGenerationsCollection(db);
  const _id = /^[a-fA-F0-9]{24}$/.test(String(id)) ? new ObjectId(String(id)) : id;
  return col.findOne({ _id });
}

module.exports = {
  getGenerationsCollection,
  buildGenerationDoc,
  ensureIndexes,
  insertGeneration,
  upsertGenerationByUserAndFolder,
  listGenerationsByUser,
  getGenerationById
};
