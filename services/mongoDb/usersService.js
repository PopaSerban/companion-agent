// services/mongoDb/usersService.js
// Thin shim to expose user-related helpers from models in the services namespace

const { ObjectId } = require('mongodb');
const { connectToDatabase } = require('./mongoClient');
const { getUserCollection, buildUser, USER_ROLES } = require('../../models/User');

function coerceToObjectId(input) {
  try {
    // Plain 24-hex string or number-like
    if (typeof input === 'string' && ObjectId.isValid(input)) {
      return new ObjectId(input);
    }
    // Already an ObjectId
    if (input && typeof input === 'object' && input.constructor && input.constructor.name === 'ObjectId') {
      return input;
    }
    // Mongo extended JSON
    if (input && typeof input === 'object' && typeof input.$oid === 'string' && ObjectId.isValid(input.$oid)) {
      return new ObjectId(input.$oid);
    }
    // Nested _id or id
    if (input && typeof input === 'object') {
      if (typeof input._id === 'string' && ObjectId.isValid(input._id)) return new ObjectId(input._id);
      if (typeof input.id === 'string' && ObjectId.isValid(input.id)) return new ObjectId(input.id);
      if (typeof input.toHexString === 'function') return new ObjectId(input.toHexString());
    }
  } catch (_) {
    // fallthrough to null
  }
  return null;
}

async function findUserById(userId) {
  const db = await connectToDatabase();
  const users = getUserCollection(db);
  const id = coerceToObjectId(userId);
  if (!id) return null;
  try {
    // Debug log for tracing lookups
    console.log('[usersService.findUserById] lookup', {
      rawUserId: userId,
      coercedId: id.toString()
    });
  } catch (_) {}
  return users.findOne({ _id: id });
}

async function findUserByEmail(email) {
  const db = await connectToDatabase();
  const users = getUserCollection(db);
  return users.findOne({ email });
}

async function findUserByStripeCustomerId(stripeCustomerId) {
  if (!stripeCustomerId) return null;
  const db = await connectToDatabase();
  const users = getUserCollection(db);
  return users.findOne({ stripeCustomerId });
}

async function updateUserById(userId, update, options = { returnDocument: 'after' }) {
  const db = await connectToDatabase();
  const users = getUserCollection(db);
  const id = coerceToObjectId(userId);
  if (!id) return null;
  try {
    console.log('[usersService.updateUserById] called', {
      rawUserId: userId,
      coercedId: id.toString(),
      updateKeys: update && typeof update === 'object' ? Object.keys(update) : typeof update,
      options
    });
  } catch (_) {}
  const result = await users.updateOne({ _id: id }, update, { upsert: false });
  try {
    console.log('[usersService.updateUserById] updateOne result', {
      acknowledged: result.acknowledged,
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
      upsertedId: result.upsertedId || null
    });
  } catch (_) {}
  if (!result.matchedCount) return null;
  // Return the latest document after update
  const doc = await users.findOne({ _id: id });
  return doc;
}

module.exports = { getUserCollection, buildUser, USER_ROLES, findUserById, findUserByEmail, findUserByStripeCustomerId, updateUserById };

