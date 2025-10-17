// services/mongoDb/sessionsService.js
// Session storage for JWT jti with sliding inactivity window and TTL cleanup

const { ObjectId } = require('mongodb');
const { connectToDatabase } = require('./mongoClient');

const DEFAULT_INACTIVITY_MIN = parseInt(process.env.SESSION_INACTIVITY_MIN || '15', 10);
const INACTIVITY_WINDOW_MS = DEFAULT_INACTIVITY_MIN * 60 * 1000; // 15 minutes default

function getSessionCollection(db) {
  return db.collection('activeSessions');
}

async function ensureActiveSessionIndexes() {
  const db = await connectToDatabase();
  const collectionName = 'activeSessions';
  const validator = {
    $jsonSchema: {
      bsonType: 'object',
      required: ['userId', 'jti', 'expiresAt', 'createdAt', 'updatedAt'],
      properties: {
        userId: { bsonType: 'objectId' },
        jti: { bsonType: 'string', minLength: 1 },
        expiresAt: { bsonType: 'date' },
        createdAt: { bsonType: 'date' },
        updatedAt: { bsonType: 'date' }
      },
      additionalProperties: true
    }
  };

  const collections = await db.listCollections({ name: collectionName }).toArray();
  if (collections.length === 0) {
    await db.createCollection(collectionName, { validator, validationLevel: 'moderate' });
  } else {
    try {
      await db.command({ collMod: collectionName, validator, validationLevel: 'moderate' });
    } catch (_) {
      // ignore if collMod not supported on this deployment
    }
  }

  const col = getSessionCollection(db);
  await col.createIndex({ userId: 1 }, { unique: true });
  await col.createIndex({ jti: 1 }, { unique: true });
  await col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
}

function computeExpiryDate(windowMs = INACTIVITY_WINDOW_MS) {
  return new Date(Date.now() + windowMs);
}

async function createSession({ userId, jti }) {
  const db = await connectToDatabase();
  const col = getSessionCollection(db);
  const now = new Date();
  const uid = typeof userId === 'string' ? new ObjectId(userId) : userId;
  const expiresAt = computeExpiryDate();
  // Replace any existing session for this user
  await col.findOneAndUpdate(
    { userId: uid },
    {
      $set: { jti, userId: uid, expiresAt, updatedAt: now },
      $setOnInsert: { createdAt: now }
    },
    { upsert: true }
  );
}

async function findSessionByJti(jti) {
  const db = await connectToDatabase();
  const col = getSessionCollection(db);
  return col.findOne({ jti });
}

async function findActiveSessionByUserId(userId) {
  const db = await connectToDatabase();
  const col = getSessionCollection(db);
  const uid = typeof userId === 'string' ? new ObjectId(userId) : userId;
  return col.findOne({ userId: uid });
}

async function extendSessionExpiryByUserId(userId) {
  const db = await connectToDatabase();
  const col = getSessionCollection(db);
  const uid = typeof userId === 'string' ? new ObjectId(userId) : userId;
  const now = new Date();
  const expiresAt = computeExpiryDate();
  await col.updateOne({ userId: uid }, { $set: { expiresAt, updatedAt: now } });
}

// Backwards-compat: update by jti as well
async function touchSession(jti) {
  const db = await connectToDatabase();
  const col = getSessionCollection(db);
  const now = new Date();
  const expiresAt = computeExpiryDate();
  await col.updateOne({ jti }, { $set: { expiresAt, updatedAt: now } });
}

// Revoke by deleting the session document (immediate invalidation)
async function revokeSession(jti) {
  const db = await connectToDatabase();
  const col = getSessionCollection(db);
  await col.deleteOne({ jti });
}

async function revokeAllSessionsForUser(userId) {
  const db = await connectToDatabase();
  const col = getSessionCollection(db);
  const uid = typeof userId === 'string' ? new ObjectId(userId) : userId;
  await col.deleteMany({ userId: uid });
}

function hasExpired(expiresAt) {
  if (!expiresAt) return true;
  return new Date(expiresAt).getTime() <= Date.now();
}

module.exports = {
  getSessionCollection,
  ensureActiveSessionIndexes,
  createSession,
  findSessionByJti,
  findActiveSessionByUserId,
  extendSessionExpiryByUserId,
  touchSession,
  revokeSession,
  revokeAllSessionsForUser,
  hasExpired,
  INACTIVITY_WINDOW_MS
};
