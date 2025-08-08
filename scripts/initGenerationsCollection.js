require('dotenv').config();

// Initialize 'generations' collection with validator and indexes
const { connectToDatabase, disconnectFromDatabase } = require('../services/mongoDb/mongoClient');

async function ensureCollection(db) {
  const collectionName = 'generations';
  const validator = {
    $jsonSchema: {
      bsonType: 'object',
      required: ['folderName', 'folderPath', 'descriptions', 'imageUrls', 'createdAt'],
      properties: {
        userId: { bsonType: ['objectId', 'string', 'null'] },
        folderName: { bsonType: 'string', minLength: 1 },
        folderPath: { bsonType: 'string', minLength: 1 },
        descriptions: {
          bsonType: 'array',
          items: { bsonType: 'string' }
        },
        imageUrls: {
          bsonType: 'array',
          items: { bsonType: 'string' }
        },
        createdAt: { bsonType: 'date' }
      },
      additionalProperties: true
    }
  };

  const collections = await db.listCollections({ name: collectionName }).toArray();
  if (collections.length === 0) {
    await db.createCollection(collectionName, { validator, validationLevel: 'moderate' });
    console.log(`Created collection '${collectionName}' with validator.`);
  } else {
    await db.command({ collMod: collectionName, validator, validationLevel: 'moderate' });
    console.log(`Updated validator for existing collection '${collectionName}'.`);
  }
}

async function ensureIndexes(db) {
  const col = db.collection('generations');
  await col.createIndex({ userId: 1, createdAt: -1 });
  // Unique per (userId, folderPath)
  await col.createIndex({ userId: 1, folderPath: 1 }, { unique: true });
  console.log('Ensured indexes on generations collection.');
}

(async () => {
  try {
    const db = await connectToDatabase();
    console.log('Connected to MongoDB DB:', db.databaseName);
    await ensureCollection(db);
    await ensureIndexes(db);
    console.log('Initialization complete.');
  } catch (err) {
    console.error('Initialization failed:', err);
    process.exit(1);
  } finally {
    await disconnectFromDatabase();
  }
})();
