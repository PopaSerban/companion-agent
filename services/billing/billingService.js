const {
  STRIPE_PRICE_STARTER,
  STRIPE_PRICE_PRO,
  STRIPE_PRICE_BUSINESS,
  STRIPE_PRICE_PACK_SMALL,
  STRIPE_PRICE_PACK_MEDIUM,
  STRIPE_PRICE_PACK_LARGE,
} = require('../../config');
const { getStripeClient } = require('./stripeClient');
const { findUserById, updateUserById } = require('../mongoDb/usersService');

const PLAN_CONFIG = {
  starter: {
    id: 'starter',
    priceId: STRIPE_PRICE_STARTER,
    creditsPerMonth: 25,
    label: 'Starter',
  },
  pro: {
    id: 'pro',
    priceId: STRIPE_PRICE_PRO,
    creditsPerMonth: 100,
    label: 'Pro',
  },
  business: {
    id: 'business',
    priceId: STRIPE_PRICE_BUSINESS,
    creditsPerMonth: 200,
    label: 'Business',
  },
};

const PACK_CONFIG = {
  small: {
    id: 'small',
    priceId: STRIPE_PRICE_PACK_SMALL,
    credits: 40,
    label: 'Small Pack',
  },
  medium: {
    id: 'medium',
    priceId: STRIPE_PRICE_PACK_MEDIUM,
    credits: 120,
    label: 'Medium Pack',
  },
  large: {
    id: 'large',
    priceId: STRIPE_PRICE_PACK_LARGE,
    credits: 260,
    label: 'Large Pack',
  },
};

function getPlanById(planId) {
  if (!planId) return null;
  return PLAN_CONFIG[planId] || null;
}

function getPlanByPriceId(priceId) {
  if (!priceId) return null;
  return (
    Object.values(PLAN_CONFIG).find((p) => p.priceId === priceId) || null
  );
}

function getPackById(packId) {
  if (!packId) return null;
  return PACK_CONFIG[packId] || null;
}

function getPackByPriceId(priceId) {
  if (!priceId) return null;
  return (
    Object.values(PACK_CONFIG).find((p) => p.priceId === priceId) || null
  );
}

async function getOrCreateStripeCustomerForUser(userIdOrDoc) {
  const stripe = getStripeClient();

  const user =
    userIdOrDoc && userIdOrDoc._id
      ? userIdOrDoc
      : await findUserById(userIdOrDoc);

  if (!user) {
    throw new Error('User not found when creating Stripe customer');
  }

  if (user.stripeCustomerId) {
    return user.stripeCustomerId;
  }

  const customer = await stripe.customers.create({
    email: user.email,
    metadata: {
      userId: String(user._id),
    },
  });

  await updateUserById(user._id, {
    $set: { stripeCustomerId: customer.id },
  });

  return customer.id;
}

module.exports = {
  PLAN_CONFIG,
  PACK_CONFIG,
  getPlanById,
  getPlanByPriceId,
  getPackById,
  getPackByPriceId,
  getOrCreateStripeCustomerForUser,
};
