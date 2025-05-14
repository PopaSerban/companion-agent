require('dotenv').config();
// Simple script to test MongoDB Atlas connection
const { connectToDatabase, disconnectFromDatabase } = require('../utils/db');

(async () => {
  try {
    const db = await connectToDatabase();
    const admin = db.admin ? db.admin() : db;
    const info = await admin.command({ ping: 1 });
    console.log('✅ MongoDB connection successful:', info);
  } catch (err) {
    console.error('❌ MongoDB connection failed:', err);
    process.exit(1);
  } finally {
    await disconnectFromDatabase();
  }
})();
