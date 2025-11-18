const { ObjectId } = require('mongodb');
const { connectToDatabase } = require('./mongoClient');
const { getUserCollection } = require('../../models/User');

function getCreditTransactionsCollection(db) {
  return db.collection('credit_transactions');
}

async function ensureCreditTransactionsIndexes() {
  const db = await connectToDatabase();
  const collectionName = 'credit_transactions';
  const validator = {
    $jsonSchema: {
      bsonType: 'object',
      required: ['userId', 'type', 'reason', 'amount', 'timestamp'],
      properties: {
        userId: { bsonType: 'objectId' },
        type: { enum: ['add', 'spend'] },
        reason: { enum: ['subscription_renewal', 'image_generation', 'pack_purchase'] },
        amount: { bsonType: 'number' },
        timestamp: { bsonType: 'date' }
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
      // ignore if collMod not supported
    }
  }

  const col = getCreditTransactionsCollection(db);
  await col.createIndex({ userId: 1, timestamp: -1 });
  await col.createIndex({ type: 1, reason: 1, timestamp: -1 });
}

function coerceToObjectId(input) {
  if (!input) return null;
  if (input instanceof ObjectId) return input;
  if (typeof input === 'string' && ObjectId.isValid(input)) return new ObjectId(input);
  if (input && typeof input === 'object') {
    if (input._id && ObjectId.isValid(input._id)) return new ObjectId(input._id);
    if (input.id && ObjectId.isValid(input.id)) return new ObjectId(input.id);
  }
  return null;
}

class InsufficientCreditsError extends Error {
  constructor(message = 'Insufficient credits') {
    super(message);
    this.name = 'InsufficientCreditsError';
  }
}

async function addCredits({ userId, amount, reason }) {
  if (!userId) throw new Error('userId is required');
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    throw new Error('amount must be a positive number');
  }
  if (!reason) throw new Error('reason is required');

  const db = await connectToDatabase();
  const users = getUserCollection(db);
  const txCol = getCreditTransactionsCollection(db);
  const uid = coerceToObjectId(userId);
  if (!uid) throw new Error('Invalid userId');

  const now = new Date();

  const userUpdateResult = await users.updateOne(
    { _id: uid },
    {
      $inc: { 'credits.total': amount },
      $set: { 'credits.lastUpdated': now }
    }
  );

  if (!userUpdateResult.matchedCount) {
    throw new Error('User not found for credit update');
  }

  await txCol.insertOne({
    userId: uid,
    type: 'add',
    reason,
    amount,
    timestamp: now
  });
}

async function spendCredits({ userId, amount, reason }) {
  if (!userId) throw new Error('userId is required');
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount <= 0) {
    throw new Error('amount must be a positive number');
  }
  if (!reason) throw new Error('reason is required');

  const db = await connectToDatabase();
  const users = getUserCollection(db);
  const txCol = getCreditTransactionsCollection(db);
  const uid = coerceToObjectId(userId);
  if (!uid) throw new Error('Invalid userId');

  const now = new Date();

  const userUpdateResult = await users.updateOne(
    { _id: uid, 'credits.total': { $gte: amount } },
    {
      $inc: {
        'credits.total': -amount,
        'credits.lifetimeSpent': amount
      },
      $set: { 'credits.lastUpdated': now }
    }
  );

  if (!userUpdateResult.matchedCount || !userUpdateResult.modifiedCount) {
    throw new InsufficientCreditsError();
  }

  await txCol.insertOne({
    userId: uid,
    type: 'spend',
    reason,
    amount: -amount,
    timestamp: now
  });
}

module.exports = {
  getCreditTransactionsCollection,
  ensureCreditTransactionsIndexes,
  addCredits,
  spendCredits,
  InsufficientCreditsError
};
