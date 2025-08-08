// models/Subscription.js
// MongoDB document shape and helpers for monthly subscription tracking.
// Uses native MongoDB driver (CommonJS) to align with the codebase style.

const { ObjectId } = require('mongodb');
const { RESOURCE_KEYS, plans } = require('../config/subscriptionPlans');

function getSubscriptionCollection(db) {
  return db.collection('subscriptions');
}

function zeroedResourceMap() {
  return Object.values(RESOURCE_KEYS).reduce((acc, key) => {
    acc[key] = 0;
    return acc;
  }, {});
}

function buildAllocatedForPlan(planId) {
  const plan = plans[planId];
  if (!plan) throw new Error(`Unknown planId: ${planId}`);
  return { ...plan.limits };
}

function startOfNextMonth(d) {
  const date = new Date(d);
  const ym = new Date(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
  // Convert to UTC date
  return new Date(Date.UTC(ym.getFullYear(), ym.getMonth(), ym.getDate()));
}

function startOfMonth(d) {
  const date = new Date(d);
  const ym = new Date(date.getUTCFullYear(), date.getUTCMonth(), 1);
  return new Date(Date.UTC(ym.getFullYear(), ym.getMonth(), ym.getDate()));
}

function computeCurrentCycle(now = new Date()) {
  const cycleStartAt = startOfMonth(now);
  const cycleEndAt = startOfNextMonth(now); // exclusive end
  return { cycleStartAt, cycleEndAt };
}

function buildInitialSubscription({ userId, planId, now = new Date() }) {
  if (!ObjectId.isValid(userId)) throw new Error('Invalid userId');
  const { cycleStartAt, cycleEndAt } = computeCurrentCycle(now);
  const allocated = buildAllocatedForPlan(planId);
  return {
    userId: new ObjectId(userId),
    planId,
    allocated, // snapshot for atomic checks
    usage: zeroedResourceMap(),
    extraPurchased: zeroedResourceMap(),
    cycleStartAt,
    cycleEndAt, // exclusive
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

module.exports = {
  getSubscriptionCollection,
  buildInitialSubscription,
  computeCurrentCycle,
  zeroedResourceMap,
};
