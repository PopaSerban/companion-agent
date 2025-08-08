// Deprecated: utils/db is now a thin wrapper around services/mongoDb
// Keeping for backward compatibility; prefer requiring from services/mongoDb directly.
const { connectToDatabase, disconnectFromDatabase } = require('../../services/mongoDb/mongoClient');

module.exports = { connectToDatabase, disconnectFromDatabase };
