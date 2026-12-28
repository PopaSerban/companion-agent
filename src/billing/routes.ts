import express, { Router } from 'express';
import { z } from 'zod';
import { userOf } from '../auth/requireUser.ts';
import { HttpError } from '../http/errors.ts';
import type { Billing } from './billing.ts';
import { packIds, planIds } from './catalog.ts';

const Subscribe = z.object({ planId: z.enum(planIds) });
const BuyPack = z.object({ packId: z.enum(packIds) });

/** For Stripe, not for users. It needs the raw body, so it must come before any body parser. */
export function stripeWebhook(billing: Billing): Router {
  return Router().post('/webhook/stripe', express.raw({ type: 'application/json', limit: '1mb' }), async (req, res) => {
    const event = billing.readEvent(req.body, req.get('stripe-signature'));
    if (!(await billing.receive(event))) {
      req.log.error({ stripeEvent: event.id, type: event.type }, 'Stripe event for an unknown customer');
    }
    res.json({ received: true });
  });
}

export function billingRoutes(billing: Billing): Router {
  const router = Router();

  router.post('/billing/create-subscription', async (req, res) => {
    const { planId } = Subscribe.parse(req.body);
    res.json({ url: await billing.subscribe(userOf(req).id, planId) });
  });

  router.post('/billing/create-credit-pack', async (req, res) => {
    const { packId } = BuyPack.parse(req.body);
    res.json({ url: await billing.buyPack(userOf(req).id, packId) });
  });

  router.post('/billing/portal', async (req, res) => {
    res.json({ url: await billing.portal(userOf(req).id) });
  });

  return router;
}

/** Stands in for the billing routes on a server without Stripe settings. */
export function billingIsOff(): Router {
  return Router().use('/billing', () => {
    throw new HttpError(503, 'billing_off', 'Payments are not set up on this server.');
  });
}
