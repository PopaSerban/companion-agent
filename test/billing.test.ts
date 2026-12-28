import assert from 'node:assert/strict';
import type { RequestListener, Server } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import express from 'express';
import Stripe from 'stripe';
import { requireUser } from '../src/auth/requireUser.ts';
import { Billing } from '../src/billing/billing.ts';
import { billingRoutes, stripeWebhook } from '../src/billing/routes.ts';
import { errorHandler } from '../src/http/errors.ts';
import { createLogger, logRequests } from '../src/http/logging.ts';
import { FakeSupabase, listen } from './support.ts';

const SECRET = 'whsec_test';
const prices = {
  STRIPE_PRICE_STARTER: 'price_starter',
  STRIPE_PRICE_PRO: 'price_pro',
  STRIPE_PRICE_BUSINESS: 'price_business',
  STRIPE_PRICE_PACK_SMALL: 'price_small',
  STRIPE_PRICE_PACK_MEDIUM: 'price_medium',
  STRIPE_PRICE_PACK_LARGE: 'price_large',
};
const subscription = (id: string, status: string, price = 'price_pro') =>
  ({ id, status, current_period_end: 1_800_000_000, items: { data: [{ price: { id: price } }] } });

/** What Stripe answers for each path. The real Stripe library talks to it. */
let stripeAnswers: Record<string, object>;
let stripeCalls: { path: string; form: URLSearchParams; key?: string }[];
const fakeStripe: RequestListener = async (req, res) => {
  let body = '';
  for await (const chunk of req) body += chunk;
  const path = (req.url ?? '').split('?')[0]!;
  stripeCalls.push({ path, form: new URLSearchParams(body), key: req.headers['idempotency-key'] as string });
  res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(stripeAnswers[path]));
};

const supabase = new FakeSupabase();
const servers: Server[] = [];
let stripe: Stripe;
let api: string;

before(async () => {
  const [database, payments] = await Promise.all([listen(supabase.listener), listen(fakeStripe)]);
  stripe = new Stripe('sk_test', { host: '127.0.0.1', port: new URL(payments.url).port, protocol: 'http' });
  const client = createClient(database.url, 'service', { auth: { persistSession: false } });
  const billing = new Billing(stripe, client, { webhookSecret: SECRET, prices }, 'https://app.example.com');
  const app = express();
  app.use(logRequests(createLogger('silent')), stripeWebhook(billing), express.json(), requireUser(client), billingRoutes(billing), errorHandler);
  const server = await listen(app);
  servers.push(database.server, payments.server, server.server);
  api = server.url;
});
beforeEach(() => {
  supabase.requests = [];
  supabase.databaseIsDown = false;
  supabase.row = { id: 'ana', email: 'ana@example.com', stripe_customer_id: 'cus_ana' };
  stripeCalls = [];
  stripeAnswers = {
    '/v1/customers': { id: 'cus_new' },
    '/v1/checkout/sessions': { id: 'cs_1', url: 'https://pay.example.com' },
    '/v1/subscriptions': { data: [] },
  };
});
after(() => servers.forEach((server) => server.close()));

async function deliver(type: string, object: object, secret = SECRET) {
  const payload = JSON.stringify({ id: 'evt_1', object: 'event', type, data: { object: { customer: 'cus_ana', ...object } } });
  const signature = stripe.webhooks.generateTestHeaderString({ payload, secret });
  const headers = { 'Content-Type': 'application/json', 'Stripe-Signature': signature };
  return (await fetch(`${api}/webhook/stripe`, { method: 'POST', headers, body: payload })).status;
}
const post = (path: string, body: object) =>
  fetch(api + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${supabase.tokens.ana}` },
    body: JSON.stringify(body),
  });
const sentTo = (path: string) => supabase.requests.filter((request) => request.path === path && request.method !== 'GET').map(({ body }) => body);
const grants = () => sentTo('/rest/v1/rpc/grant_credits');

test('only events signed by Stripe count', async () => {
  assert.equal(await deliver('invoice.paid', { id: 'in_1' }, 'whsec_wrong'), 400);
  assert.deepEqual(supabase.requests, []);
});

test('a credit pack adds credits only when it is paid', async () => {
  const session = { id: 'cs_1', mode: 'payment', payment_status: 'unpaid', metadata: { packId: 'medium' } };
  stripeAnswers['/v1/checkout/sessions/cs_1'] = session;
  assert.equal(await deliver('checkout.session.completed', { id: 'cs_1' }), 200);
  assert.deepEqual(grants(), []);

  stripeAnswers['/v1/checkout/sessions/cs_1'] = { ...session, payment_status: 'paid' };
  assert.equal(await deliver('checkout.session.async_payment_succeeded', { id: 'cs_1' }), 200);
  assert.deepEqual(grants(), [{ p_user_id: 'ana', p_amount: 120, p_reason: 'pack_purchase', p_source: 'stripe:cs_1' }]);
});

test('each paid month adds the credits of the plan, a change of plan does not', async () => {
  const lines = { data: [{ proration: true, price: { id: 'price_starter' } }, { proration: false, price: { id: 'price_pro' } }] };
  stripeAnswers['/v1/invoices/in_1'] = { id: 'in_1', billing_reason: 'subscription_cycle', lines };
  await deliver('invoice.paid', { id: 'in_1' });
  assert.deepEqual(grants(), [{ p_user_id: 'ana', p_amount: 100, p_reason: 'subscription_renewal', p_source: 'stripe:in_1' }]);

  stripeAnswers['/v1/invoices/in_2'] = { id: 'in_2', billing_reason: 'subscription_update', lines };
  await deliver('invoice.paid', { id: 'in_2' });
  assert.equal(grants().length, 1);
});

test('the end of an old subscription does not hide the open one', async () => {
  stripeAnswers['/v1/subscriptions'] = { data: [subscription('sub_newest', 'canceled'), subscription('sub_open', 'active', 'price_starter')] };
  await deliver('customer.subscription.deleted', { id: 'sub_newest' });
  const [saved] = sentTo('/rest/v1/users');
  assert.equal(saved.subscription.subscriptionId, 'sub_open');
  assert.equal(saved.subscription.planId, 'starter');
});

test('Stripe tries again after a database error, and unknown customers stay visible', async () => {
  supabase.databaseIsDown = true;
  assert.equal(await deliver('invoice.paid', { id: 'in_1' }), 500);

  supabase.databaseIsDown = false;
  supabase.row = null;
  assert.equal(await deliver('invoice.paid', { id: 'in_1' }), 200);
  assert.equal(sentTo('/rest/v1/billing_events')[0].processed, false);
  assert.deepEqual(grants(), []);
});

test('a first purchase creates one customer and returns the payment page', async () => {
  supabase.row = { id: 'ana', email: 'ana@example.com', stripe_customer_id: null };
  const response = await post('/billing/create-credit-pack', { packId: 'small' });
  assert.deepEqual(await response.json(), { url: 'https://pay.example.com' });

  const [customer, checkout] = stripeCalls;
  assert.equal(customer?.key, 'customer:ana');
  assert.deepEqual(sentTo('/rest/v1/users'), [{ stripe_customer_id: 'cus_new' }]);
  assert.equal(checkout?.form.get('customer'), 'cus_new');
  assert.equal(checkout?.form.get('line_items[0][price]'), 'price_small');
  assert.equal((await post('/billing/create-credit-pack', { packId: 'constructor' })).status, 400);
});

test('nobody can buy a second subscription', async () => {
  stripeAnswers['/v1/subscriptions'] = { data: [subscription('sub_1', 'past_due')] };
  assert.equal((await post('/billing/create-subscription', { planId: 'pro' })).status, 409);
  stripeAnswers['/v1/subscriptions'] = { data: [subscription('sub_1', 'canceled')] };
  assert.equal((await post('/billing/create-subscription', { planId: 'pro' })).status, 200);
});
