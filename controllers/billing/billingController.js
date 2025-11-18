const { getStripeClient } = require('../../services/billing/stripeClient');
const {
  getPlanById,
  getPackById,
  getOrCreateStripeCustomerForUser,
} = require('../../services/billing/billingService');
const { FRONTEND_URL } = require('../../config');
const { findUserById, updateUserById } = require('../../services/mongoDb/usersService');

async function createSubscriptionCheckout(req, res, next) {
  try {
    const { planId } = req.body || {};
    if (!planId) {
      return res.status(400).json({ error: 'planId is required' });
    }

    const plan = getPlanById(planId);
    if (!plan || !plan.priceId) {
      return res.status(400).json({ error: 'Invalid or unconfigured planId' });
    }

    if (!req.user || !req.user.id) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const userId = req.user.id;
    const user = await findUserById(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const currentStatus = user.subscription && user.subscription.status;
    if (currentStatus && currentStatus !== 'canceled') {
      return res.status(409).json({
        error: 'You already have an active subscription. Use the billing portal to upgrade or downgrade your plan.',
        status: currentStatus,
      });
    }

    const customerId = await getOrCreateStripeCustomerForUser(userId);
    const stripe = getStripeClient();

    // Extra safety: ensure there is no active/trialing subscription in Stripe
    if (user.stripeCustomerId) {
      const subs = await stripe.subscriptions.list({
        customer: user.stripeCustomerId,
        status: 'all',
        limit: 10,
      });
      const hasActiveStripeSub = (subs.data || []).some((s) =>
        ['active', 'trialing', 'past_due', 'incomplete', 'incomplete_expired', 'unpaid'].includes(s.status)
      );
      if (hasActiveStripeSub) {
        return res.status(409).json({
          error: 'You already have an active Stripe subscription. Use the billing portal to manage your plan.',
        });
      }
    }

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [
        {
          price: plan.priceId,
          quantity: 1,
        },
      ],
      success_url: `${FRONTEND_URL}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${FRONTEND_URL}/billing/cancel`,
      metadata: {
        userId: String(userId),
        planId: plan.id,
        type: 'subscription',
      },
    });

    return res.json({ url: session.url });
  } catch (err) {
    return next(err);
  }
}

async function updateSubscriptionPlan(req, res, next) {
  try {
    const { planId } = req.body || {};
    if (!planId) {
      return res.status(400).json({ error: 'planId is required' });
    }

    const plan = getPlanById(planId);
    if (!plan || !plan.priceId) {
      return res.status(400).json({ error: 'Invalid or unconfigured planId' });
    }

    if (!req.user || !req.user.id) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const userId = req.user.id;
    const user = await findUserById(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const customerId = await getOrCreateStripeCustomerForUser(userId);
    const stripe = getStripeClient();

    // Discover any existing active subscription, to be replaced after upgrade/downgrade
    const subs = await stripe.subscriptions.list({
      customer: customerId,
      status: 'all',
      limit: 10,
    });

    const activeSub = (subs.data || []).find((s) =>
      ['active', 'trialing', 'past_due', 'incomplete', 'incomplete_expired', 'unpaid'].includes(s.status)
    );

    // Create a new Checkout session for the target plan; old subscription will be
    // canceled from the webhook handler once the new subscription is successfully created.
    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer: customerId,
      line_items: [
        {
          price: plan.priceId,
          quantity: 1,
        },
      ],
      success_url: `${FRONTEND_URL}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${FRONTEND_URL}/billing/cancel`,
      metadata: {
        userId: String(userId),
        planId: plan.id,
        type: 'subscription_update',
        replaceSubscriptionId: activeSub ? activeSub.id : '',
      },
      subscription_data: activeSub
        ? {
            metadata: {
              replaceSubscriptionId: activeSub.id,
            },
          }
        : undefined,
    });

    return res.json({ url: session.url });
  } catch (err) {
    return next(err);
  }
}

async function createCreditPackCheckout(req, res, next) {
  try {
    const { packId } = req.body || {};
    if (!packId) {
      return res.status(400).json({ error: 'packId is required' });
    }

    const pack = getPackById(packId);
    if (!pack || !pack.priceId) {
      return res.status(400).json({ error: 'Invalid or unconfigured packId' });
    }

    if (!req.user || !req.user.id) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const userId = req.user.id;
    const customerId = await getOrCreateStripeCustomerForUser(userId);
    const stripe = getStripeClient();

    const session = await stripe.checkout.sessions.create({
      mode: 'payment',
      customer: customerId,
      line_items: [
        {
          price: pack.priceId,
          quantity: 1,
        },
      ],
      success_url: `${FRONTEND_URL}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${FRONTEND_URL}/billing/cancel`,
      metadata: {
        userId: String(userId),
        packId: pack.id,
        type: 'credit_pack',
      },
    });

    return res.json({ url: session.url });
  } catch (err) {
    return next(err);
  }
}

async function createBillingPortalSession(req, res, next) {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const userId = req.user.id;
    const customerId = await getOrCreateStripeCustomerForUser(userId);
    const stripe = getStripeClient();

    const portalSession = await stripe.billingPortal.sessions.create({
      customer: customerId,
      return_url: `${FRONTEND_URL}/billing/portal/return`,
    });

    return res.json({ url: portalSession.url });
  } catch (err) {
    return next(err);
  }
}

async function cancelSubscription(req, res, next) {
  try {
    if (!req.user || !req.user.id) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const userId = req.user.id;
    const user = await findUserById(userId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }

    const stripe = getStripeClient();

    if (!user.stripeCustomerId) {
      return res.status(400).json({ error: 'No active subscription to cancel' });
    }

    const subs = await stripe.subscriptions.list({
      customer: user.stripeCustomerId,
      status: 'all',
      limit: 10,
    });

    const activeSub = (subs.data || []).find((s) =>
      ['active', 'trialing', 'past_due', 'incomplete', 'incomplete_expired', 'unpaid'].includes(s.status)
    );

    if (!activeSub) {
      return res.status(400).json({ error: 'No active subscription to cancel' });
    }

    const canceled = await stripe.subscriptions.cancel(activeSub.id);

    const update = {
      'subscription.status': canceled.status || 'canceled',
      'subscription.subscriptionId': canceled.id,
      'subscription.priceId': canceled.items && canceled.items.data && canceled.items.data[0] && canceled.items.data[0].price && canceled.items.data[0].price.id
        ? canceled.items.data[0].price.id
        : (user.subscription && user.subscription.priceId),
      'subscription.currentPeriodEnd': canceled.current_period_end
        ? new Date(canceled.current_period_end * 1000)
        : null,
    };

    await updateUserById(userId, { $set: update });

    return res.json({
      success: true,
      subscriptionId: canceled.id,
      status: canceled.status,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createSubscriptionCheckout,
  createCreditPackCheckout,
  createBillingPortalSession,
  updateSubscriptionPlan,
  cancelSubscription,
};
