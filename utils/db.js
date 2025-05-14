// MongoDB Atlas connection utility (best practices, context7-guided)
const { MongoClient } = require('mongodb');

// Set your MongoDB Atlas URI in the .env file as MONGODB_URI
const MONGODB_URI = process.env.MONGODB_URI;
const MONGODB_DB = process.env.MONGODB_DB || 'bookAgent';

let client;
let db;

async function connectToDatabase() {
  if (db) return db;
  client = new MongoClient(MONGODB_URI, {
    useNewUrlParser: true,
    useUnifiedTopology: true
  });
  await client.connect();
  db = client.db(MONGODB_DB);
  return db;
}

async function disconnectFromDatabase() {
  if (client) await client.close();
  db = null;
  client = null;
}

module.exports = { connectToDatabase, disconnectFromDatabase };
