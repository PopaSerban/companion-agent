// services/mongoDb/index.js
// Barrel export for MongoDB services

const client = require('./mongoClient');
const generations = require('./generationsService');

module.exports = {
  ...client,
  ...generations
};
