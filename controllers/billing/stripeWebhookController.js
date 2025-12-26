const { getStripeClient } = require('../../services/billing/stripeClient');
const { STRIPE_WEBHOOK_SECRET } = require('../../config');
const {
  insertBillingEvent,
  findBillingEventById,
  markBillingEventProcessed,
} = require('../../services/supabase/billingEventsService');
const {
  findUserById,
  findUserByStripeCustomerId,
  updateUserById,
} = require('../../services/supabase/usersService');
const { addCredits } = require('../../services/supabase/creditsService');
const {
  getPlanByPriceId,
  getPackById,
} = require('../../services/billing/billingService');

async function stripeWebhookHandler(req, res, next) {
  const stripe = getStripeClient();
  const sig = req.headers['stripe-signature'];

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, STRIPE_WEBHOOK_SECRET);
  } catch (err) {
    console.error('[Stripe Webhook] Signature verification failed', {
      message: err.message,
      hasSecret: !!STRIPE_WEBHOOK_SECRET,
    });
    return res.status(400).json({ error: `Webhook signature verification failed: ${err.message}` });
  }

  const stripeEventId = event.id;

  try {
    const existing = await findBillingEventById(stripeEventId);
    if (existing && existing.processed) {
      return res.json({ received: true, duplicate: true });
    }

    if (!existing) {
      let userId = null;
      const eventData = event.data && event.data.object ? event.data.object : {};
      const customerId = eventData.customer;

      if (customerId) {
        try {
          const user = await findUserByStripeCustomerId(customerId);
          if (user) {
            userId = user.id;
          }
        } catch (e) {
          // Ignore if user not found, we still want to log the event
          console.warn(`[Stripe Webhook] Could not find user for customer ID: ${customerId}`);
        }
      }

      await insertBillingEvent({
        userId,
        stripeEventId,
        type: event.type,
        data: eventData,
      });
    }

    switch (event.type) {
      case 'checkout.session.completed':
        await handleCheckoutSessionCompleted(event);
        break;
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        await handleCustomerSubscriptionEvent(event);
        break;
      case 'invoice.paid':
        await handleInvoicePaid(event);
        break;
      case 'invoice.payment_failed':
        await handleInvoicePaymentFailed(event);
        break;
      default:
        break;
    }

    await markBillingEventProcessed(stripeEventId);
    return res.json({ received: true });
  } catch (err) {
    return next(err);
  }
}

async function handleCheckoutSessionCompleted(event) {
  const session = event.data.object;
  const customerId = session.customer;
  const metadata = session.metadata || {};

  const user = metadata.userId
    ? await findUserById(metadata.userId)
    : await findUserByStripeCustomerId(customerId);
  if (!user) return;

  if (metadata.type === 'credit_pack' || session.mode === 'payment') {
    const packId = metadata.packId || metadata.pack || null;
    const pack = packId ? getPackById(packId) : null;
    if (pack && pack.credits) {
      await addCredits({
        userId: user.id,
        amount: pack.credits,
        reason: 'pack_purchase',
      });
    }
  }
}

async function handleCustomerSubscriptionEvent(event) {
  const subscription = event.data.object;
  const customerId = subscription.customer;
  const priceId = subscription.items && subscription.items.data && subscription.items.data[0] && subscription.items.data[0].price && subscription.items.data[0].price.id;
  const plan = getPlanByPriceId(priceId);

  console.log('[Stripe Webhook] Subscription event received', {
    eventType: event.type,
    subscriptionId: subscription.id,
    customerId,
    priceId,
    hasPlan: !!plan,
  });

  const user = await findUserByStripeCustomerId(customerId);
  if (!user) {
    console.warn('[Stripe Webhook] No user found for subscription event', { customerId });
    return;
  }

  const replaceSubscriptionId = subscription.metadata && subscription.metadata.replaceSubscriptionId;

  const newSubscriptionData = {
    subscriptionId: subscription.id,
    status: subscription.status,
    currentPeriodEnd: subscription.current_period_end
      ? new Date(subscription.current_period_end * 1000)
      : null,
    priceId: priceId,
    planId: plan ? plan.id : (user.subscription && user.subscription.planId),
  };

  await updateUserById(user.id, { subscription: newSubscriptionData });

  if (event.type === 'customer.subscription.created') {
    if (plan && plan.creditsPerMonth) {
      console.log('[Stripe Webhook] Adding credits on subscription.created', {
        userId: String(user.id),
        planId: plan.id,
        credits: plan.creditsPerMonth,
      });
      await addCredits({
        userId: user.id,
        amount: plan.creditsPerMonth,
        reason: 'subscription_renewal',
      });
    } else {
      console.warn('[Stripe Webhook] No plan found for subscription.created; skipping credit grant', {
        priceId,
      });
    }

    if (replaceSubscriptionId) {
      const stripe = getStripeClient();
      try {
        await stripe.subscriptions.cancel(replaceSubscriptionId);
      } catch (err) {
        if (!(err && (err.code === 'resource_missing' || (err.message && err.message.includes('No such subscription'))))) {
          throw err;
        }
      }
    }
  }

  if (event.type === 'customer.subscription.deleted') {
    await updateUserById(user.id, {
      subscription: { ...user.subscription, status: 'canceled' },
    });
  }
}

async function handleInvoicePaid(event) {
  const invoice = event.data.object;
  const customerId = invoice.customer;

  if (invoice.billing_reason !== 'subscription_cycle') {
    console.log('[Stripe Webhook] Invoice paid ignored (not subscription_cycle)', {
      invoiceId: invoice.id,
      customerId,
      billingReason: invoice.billing_reason,
    });
    return;
  }

  const line = invoice.lines && invoice.lines.data && invoice.lines.data[0];
  const priceId = line && line.price && line.price.id;
  const plan = getPlanByPriceId(priceId);
  if (!plan) {
    console.warn('[Stripe Webhook] Invoice paid but no plan matched for priceId; skipping credits', {
      invoiceId: invoice.id,
      customerId,
      priceId,
    });
    return;
  }

  const user = await findUserByStripeCustomerId(customerId);
  if (!user) {
    console.warn('[Stripe Webhook] Invoice paid but no user found for customer', { customerId });
    return;
  }

  if (plan.creditsPerMonth) {
    console.log('[Stripe Webhook] Adding credits on invoice.paid', {
      invoiceId: invoice.id,
      userId: String(user.id),
      planId: plan.id,
      credits: plan.creditsPerMonth,
    });
    await addCredits({
      userId: user.id,
      amount: plan.creditsPerMonth,
      reason: 'subscription_renewal',
    });
  }
}

async function handleInvoicePaymentFailed(event) {
  const invoice = event.data.object;
  const customerId = invoice.customer;
  const user = await findUserByStripeCustomerId(customerId);
  if (!user) return;

  await updateUserById(user.id, {
    subscription: { ...user.subscription, status: 'past_due' },
  });
}

module.exports = { stripeWebhookHandler };
