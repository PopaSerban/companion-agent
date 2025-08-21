// services/mongoDb/sessionsService.js
// Session storage for JWT jti with sliding inactivity window

const { ObjectId } = require('mongodb');
const { connectToDatabase } = require('./mongoClient');

const DEFAULT_INACTIVITY_MIN = parseInt(process.env.SESSION_INACTIVITY_MIN || '15', 10);
const INACTIVITY_WINDOW_MS = DEFAULT_INACTIVITY_MIN * 60 * 1000; // 15 minutes default

function getSessionCollection(db) {
  return db.collection('sessions');
}

async function createSession({ userId, jti }) {
  const db = await connectToDatabase();
  const sessions = getSessionCollection(db);
  const now = new Date();
  await sessions.insertOne({
    jti,
    userId: typeof userId === 'string' ? new ObjectId(userId) : userId,
    lastActivity: now,
    revoked: false,
    createdAt: now,
    updatedAt: now
  });
}

async function findSessionByJti(jti) {
  const db = await connectToDatabase();
  const sessions = getSessionCollection(db);
  return sessions.findOne({ jti });
}

async function touchSession(jti) {
  const db = await connectToDatabase();
  const sessions = getSessionCollection(db);
  const now = new Date();
  await sessions.updateOne({ jti }, { $set: { lastActivity: now, updatedAt: now } });
}

async function revokeSession(jti) {
  const db = await connectToDatabase();
  const sessions = getSessionCollection(db);
  await sessions.updateOne({ jti }, { $set: { revoked: true, updatedAt: new Date() } });
}

async function revokeAllSessionsForUser(userId) {
  const db = await connectToDatabase();
  const sessions = getSessionCollection(db);
  const id = typeof userId === 'string' ? new ObjectId(userId) : userId;
  await sessions.updateMany({ userId: id }, { $set: { revoked: true, updatedAt: new Date() } });
}

function isInactive(lastActivity, windowMs = INACTIVITY_WINDOW_MS) {
  if (!lastActivity) return true;
  const diff = Date.now() - new Date(lastActivity).getTime();
  return diff > windowMs;
}

module.exports = {
  getSessionCollection,
  createSession,
  findSessionByJti,
  touchSession,
  revokeSession,
  revokeAllSessionsForUser,
  isInactive,
  INACTIVITY_WINDOW_MS
};
