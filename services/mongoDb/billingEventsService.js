const { connectToDatabase } = require('./mongoClient');

function getBillingEventsCollection(db) {
  return db.collection('billing_events');
}

async function ensureBillingEventsIndexes() {
  const db = await connectToDatabase();
  const collectionName = 'billing_events';
  const validator = {
    $jsonSchema: {
      bsonType: 'object',
      required: ['stripeEventId', 'type', 'data', 'processed', 'timestamp'],
      properties: {
        stripeEventId: { bsonType: 'string' },
        type: { bsonType: 'string' },
        data: { bsonType: 'object' },
        processed: { bsonType: 'bool' },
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

  const col = getBillingEventsCollection(db);
  await col.createIndex({ stripeEventId: 1 }, { unique: true });
  await col.createIndex({ type: 1, timestamp: -1 });
}

async function findBillingEventById(stripeEventId) {
  const db = await connectToDatabase();
  const col = getBillingEventsCollection(db);
  return col.findOne({ stripeEventId });
}

async function insertBillingEvent({ stripeEventId, type, data }) {
  const db = await connectToDatabase();
  const col = getBillingEventsCollection(db);
  const now = new Date();
  await col.updateOne(
    { stripeEventId },
    {
      $setOnInsert: {
        stripeEventId,
        type,
        data,
        processed: false,
        timestamp: now
      }
    },
    { upsert: true }
  );
}

async function markBillingEventProcessed(stripeEventId) {
  const db = await connectToDatabase();
  const col = getBillingEventsCollection(db);
  await col.updateOne(
    { stripeEventId },
    { $set: { processed: true } }
  );
}

module.exports = {
  getBillingEventsCollection,
  ensureBillingEventsIndexes,
  findBillingEventById,
  insertBillingEvent,
  markBillingEventProcessed
};
