// User model for MongoDB Atlas
// Fields: email (unique), passwordHash, name, surname, dateOfBirth, role, createdAt

const { ObjectId } = require('mongodb');

const USER_ROLES = ['admin', 'basic', 'pro', 'ultrapro'];

function getUserCollection(db) {
  return db.collection('users');
}

function buildUser({ email, passwordHash, name, surname, dateOfBirth, role }) {
  if (!USER_ROLES.includes(role)) throw new Error('Invalid role');
  return {
    email,
    passwordHash,
    name,
    surname,
    dateOfBirth, // ISO string (YYYY-MM-DD)
    role,
    createdAt: new Date(),
    stripeCustomerId: null,
    subscription: {
      subscriptionId: null,
      planId: null,
      status: null,
      currentPeriodEnd: null,
      priceId: null,
    },
    credits: {
      total: 0,
      lifetimeSpent: 0,
      lastUpdated: new Date(),
    },
  };
}

module.exports = {
  getUserCollection,
  buildUser,
  USER_ROLES
};
