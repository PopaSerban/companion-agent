// services/mongoDb/index.js
// Barrel export for MongoDB services

const client = require('./mongoClient');
const generations = require('./generationsService');
const subscriptions = require('./subscriptionsService');

module.exports = {
  ...client,
  ...generations,
  ...subscriptions
};
