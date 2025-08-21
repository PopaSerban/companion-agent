// services/mongoDb/usersService.js
// Thin shim to expose user-related helpers from models in the services namespace

const { ObjectId } = require('mongodb');
const { connectToDatabase } = require('./mongoClient');
const { getUserCollection, buildUser, USER_ROLES } = require('../../models/User');

async function findUserById(userId) {
  const db = await connectToDatabase();
  const users = getUserCollection(db);
  const id = typeof userId === 'string' ? new ObjectId(userId) : userId;
  return users.findOne({ _id: id });
}

async function findUserByEmail(email) {
  const db = await connectToDatabase();
  const users = getUserCollection(db);
  return users.findOne({ email });
}

async function updateUserById(userId, update, options = { returnDocument: 'after' }) {
  const db = await connectToDatabase();
  const users = getUserCollection(db);
  const id = typeof userId === 'string' ? new ObjectId(userId) : userId;
  const res = await users.findOneAndUpdate({ _id: id }, update, options);
  return res.value || null;
}

module.exports = { getUserCollection, buildUser, USER_ROLES, findUserById, findUserByEmail, updateUserById };
