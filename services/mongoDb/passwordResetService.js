// services/mongoDb/passwordResetService.js
// Password reset token storage and validation (MongoDB native driver)

const { ObjectId } = require('mongodb');
const crypto = require('crypto');
const { connectToDatabase } = require('./mongoClient');

const DEFAULT_TTL_MIN = parseInt(process.env.RESET_TOKEN_TTL_MIN || '10', 10);

function getCollection(db) {
  return db.collection('password_reset_tokens');
}

function hashToken(rawToken) {
  return crypto.createHash('sha256').update(rawToken, 'utf8').digest('hex');
}

async function ensureIndexes() {
  const db = await connectToDatabase();
  const col = getCollection(db);
  // TTL index: documents expire automatically after expiresAt
  await col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  await col.createIndex({ hashedToken: 1 }, { unique: true });
  await col.createIndex({ userId: 1 });
}

/**
 * Delete any existing (not yet expired) tokens for a user to allow only one active token.
 */
async function deleteActiveTokensForUser(userId) {
  const db = await connectToDatabase();
  const col = getCollection(db);
  const id = typeof userId === 'string' ? new ObjectId(userId) : userId;
  await col.deleteMany({ userId: id });
}

/**
 * Create a new reset token for a user and return the raw token for emailing.
 */
async function createResetTokenForUser(userId, ttlMin = DEFAULT_TTL_MIN) {
  await ensureIndexes();
  const db = await connectToDatabase();
  const col = getCollection(db);

  const rawToken = crypto.randomBytes(32).toString('hex'); // 64 chars
  const hashed = hashToken(rawToken);
  const now = new Date();
  const expiresAt = new Date(now.getTime() + ttlMin * 60 * 1000);
  const id = typeof userId === 'string' ? new ObjectId(userId) : userId;

  await col.insertOne({
    userId: id,
    hashedToken: hashed,
    expiresAt,
    createdAt: now,
  });

  return { rawToken, expiresAt };
}

/**
 * Given a raw token, return the token document if valid, else null.
 */
async function findValidToken(rawToken) {
  const db = await connectToDatabase();
  const col = getCollection(db);
  const hashed = hashToken(rawToken);
  const doc = await col.findOne({ hashedToken: hashed });
  if (!doc) return null;
  if (doc.expiresAt && new Date(doc.expiresAt).getTime() < Date.now()) return null;
  return doc;
}

async function deleteTokenByHash(hashedToken) {
  const db = await connectToDatabase();
  const col = getCollection(db);
  await col.deleteOne({ hashedToken });
}

module.exports = {
  ensureIndexes,
  deleteActiveTokensForUser,
  createResetTokenForUser,
  findValidToken,
  deleteTokenByHash,
  hashToken,
};
