const Stripe = require('stripe');
const { STRIPE_SECRET_KEY } = require('../../config');

let stripeInstance = null;

function getStripeClient() {
  if (stripeInstance) return stripeInstance;
  if (!STRIPE_SECRET_KEY) {
    throw new Error('STRIPE_SECRET_KEY is not configured');
  }
  stripeInstance = new Stripe(STRIPE_SECRET_KEY);
  return stripeInstance;
}

module.exports = { getStripeClient };
