// services/mongoDb/mongoClient.js
// Centralized MongoDB client utilities (native driver, CommonJS)

const { MongoClient } = require('mongodb');

const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_DB = process.env.MONGODB_DB || 'bookAgent';

let client;
let db;
let connectingPromise;

async function connectToDatabase() {
  if (db) return db;
  if (connectingPromise) return connectingPromise;
  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI is not set');
  }
  client = new MongoClient(MONGODB_URI);
  connectingPromise = client
    .connect()
    .then(() => {
      db = client.db(MONGODB_DB);
      return db;
    })
    .finally(() => {
      connectingPromise = null;
    });
  return connectingPromise;
}

async function disconnectFromDatabase() {
  if (client) {
    await client.close();
  }
  client = null;
  db = null;
}

module.exports = { connectToDatabase, disconnectFromDatabase };
