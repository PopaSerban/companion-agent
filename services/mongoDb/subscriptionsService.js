// services/mongoDb/subscriptionsService.js
// Core subscription CRUD and quota management (native MongoDB driver).
// Keep functions small and composable so other endpoints can import and reuse.

const { ObjectId } = require('mongodb');
const { connectToDatabase } = require('./mongoClient');
const { getSubscriptionCollection, buildInitialSubscription, computeCurrentCycle, zeroedResourceMap } = require('../../models/Subscription');
const { RESOURCE_KEYS, plans, defaultPlanId } = require('../../config/subscriptionPlans');

function assertResourceKey(resourceKey) {
  const valid = Object.values(RESOURCE_KEYS).includes(resourceKey);
  if (!valid) throw new Error(`Invalid resourceKey: ${resourceKey}`);
}

async function ensureIndexes(db) {
  const col = getSubscriptionCollection(db);
  await col.createIndex({ userId: 1 }, { name: 'userId_1' });
  await col.createIndex({ userId: 1, cycleStartAt: 1 }, { name: 'user_cycleStart_1' });
}

function remainingFor(doc) {
  const out = {};
  for (const key of Object.values(RESOURCE_KEYS)) {
    const allocated = doc.allocated?.[key] || 0;
    const extra = doc.extraPurchased?.[key] || 0;
    const used = doc.usage?.[key] || 0;
    out[key] = Math.max(0, (allocated + extra) - used);
  }
  return out;
}

async function getOrInitCurrentCycle(db, userId, planId = defaultPlanId, now = new Date()) {
  if (!ObjectId.isValid(userId)) throw new Error('Invalid userId');
  const col = getSubscriptionCollection(db);

  // Find existing doc
  let doc = await col.findOne({ userId: new ObjectId(userId) });

  // Create if missing
  if (!doc) {
    doc = buildInitialSubscription({ userId, planId, now });
    const { insertedId } = await col.insertOne(doc);
    doc._id = insertedId;
    return doc;
  }

  // Refresh cycle if expired
  const nowDate = new Date(now);
  if (!(nowDate >= doc.cycleStartAt && nowDate < doc.cycleEndAt)) {
    const { cycleStartAt, cycleEndAt } = computeCurrentCycle(nowDate);
    const reset = {
      cycleStartAt,
      cycleEndAt,
      usage: zeroedResourceMap(),
      extraPurchased: zeroedResourceMap(), // extras are monthly
      updatedAt: new Date(),
    };
    await col.updateOne({ _id: doc._id }, { $set: reset });
    doc = { ...doc, ...reset };
  }

  return doc;
}

async function getSubscriptionViewByUserId(userId) {
  const db = await connectToDatabase();
  await ensureIndexes(db);
  const doc = await getOrInitCurrentCycle(db, userId);
  return toView(doc);
}

function toView(doc) {
  return {
    _id: doc._id,
    userId: doc.userId,
    planId: doc.planId,
    allocated: doc.allocated,
    usage: doc.usage,
    extraPurchased: doc.extraPurchased,
    remaining: remainingFor(doc),
    cycleStartAt: doc.cycleStartAt,
    cycleEndAt: doc.cycleEndAt,
    updatedAt: doc.updatedAt,
  };
}

async function setUserPlan(userId, planId) {
  const db = await connectToDatabase();
  const col = getSubscriptionCollection(db);
  if (!plans[planId]) throw new Error(`Unknown planId: ${planId}`);

  const doc = await getOrInitCurrentCycle(db, userId);
  const allocated = plans[planId].limits;
  const update = {
    planId,
    allocated,
    updatedAt: new Date(),
  };
  await col.updateOne({ _id: doc._id }, { $set: update });
  const next = { ...doc, ...update };
  return toView(next);
}

async function addExtraCredits(userId, increments) {
  // increments: { [resourceKey]: number }
  const db = await connectToDatabase();
  const col = getSubscriptionCollection(db);
  const doc = await getOrInitCurrentCycle(db, userId);

  const $inc = {};
  for (const [key, value] of Object.entries(increments || {})) {
    assertResourceKey(key);
    const amount = Number(value) || 0;
    if (amount <= 0) continue;
    $inc[`extraPurchased.${key}`] = amount;
  }
  if (Object.keys($inc).length === 0) return toView(doc);

  await col.updateOne({ _id: doc._id }, { $inc, $set: { updatedAt: new Date() } });
  const next = await col.findOne({ _id: doc._id });
  return toView(next);
}

async function consumeQuota(userId, resourceKey, amount = 1, now = new Date()) {
  assertResourceKey(resourceKey);
  const db = await connectToDatabase();
  const col = getSubscriptionCollection(db);
  const doc = await getOrInitCurrentCycle(db, userId, undefined, now);

  // Atomic check-and-increment using $expr
  const pathAllocated = `$allocated.${resourceKey}`;
  const pathExtra = `$extraPurchased.${resourceKey}`;
  const pathUsage = `$usage.${resourceKey}`;

  const filter = {
    _id: doc._id,
    $expr: {
      $gte: [
        { $add: [ { $add: [ pathAllocated, pathExtra ] }, { $multiply: [ -1, pathUsage ] } ] },
        amount
      ]
    }
  };

  const update = {
    $inc: { [`usage.${resourceKey}`]: amount },
    $set: { updatedAt: new Date() }
  };

  const res = await col.findOneAndUpdate(filter, update, { returnDocument: 'after' });
  if (!res.value) {
    const view = toView(doc);
    const remaining = view.remaining?.[resourceKey] ?? 0;
    const err = new Error(`Quota exceeded for ${resourceKey}. Remaining: ${remaining}`);
    err.code = 'QUOTA_EXCEEDED';
    err.remaining = remaining;
    throw err;
  }
  return toView(res.value);
}

module.exports = {
  ensureIndexes,
  getSubscriptionViewByUserId,
  setUserPlan,
  addExtraCredits,
  consumeQuota,
  RESOURCE_KEYS,
};
