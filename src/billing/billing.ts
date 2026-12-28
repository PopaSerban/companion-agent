import type { SupabaseClient } from '@supabase/supabase-js';
import type Stripe from 'stripe';
import { HttpError } from '../http/errors.ts';
import { PACKS, PLANS, isPackId, planOfPrice, type PackId, type PlanId, type Prices } from './catalog.ts';

type Customer = { id: string; email: string; stripe_customer_id: string | null };
type StripeSettings = { webhookSecret: string; prices: Prices };
type CreditReason = 'pack_purchase' | 'subscription_renewal';

const ENDED = new Set<Stripe.Subscription.Status>(['canceled', 'incomplete_expired']);
const isOpen = (subscription: Stripe.Subscription) => !ENDED.has(subscription.status);

/**
 * Sells plans and credit packs, and gives out the credits once Stripe has the money.
 *
 * Stripe can deliver an event late, twice or in the wrong order. So an event only says what to
 * look at: the current state is read from Stripe, and each payment can add credits only once.
 */
export class Billing {
  private readonly stripe: Stripe;
  private readonly supabase: SupabaseClient;
  private readonly webhookSecret: string;
  private readonly prices: Prices;
  private readonly webApp: string;

  constructor(stripe: Stripe, supabase: SupabaseClient, settings: StripeSettings, webApp: string) {
    this.stripe = stripe;
    this.supabase = supabase;
    this.webhookSecret = settings.webhookSecret;
    this.prices = settings.prices;
    this.webApp = webApp;
  }

  /** Returns the address of the payment page. */
  async subscribe(userId: string, planId: PlanId): Promise<string> {
    const customer = await this.stripeCustomerOf(userId);
    if ((await this.subscriptionsOf(customer)).some(isOpen)) {
      throw new HttpError(409, 'already_subscribed', 'You already have a subscription. Use the billing portal to change your plan.');
    }
    return this.checkout(customer, 'subscription', this.prices[PLANS[planId].priceSetting], { planId });
  }

  /** Returns the address of the payment page. */
  async buyPack(userId: string, packId: PackId): Promise<string> {
    const customer = await this.stripeCustomerOf(userId);
    return this.checkout(customer, 'payment', this.prices[PACKS[packId].priceSetting], { packId });
  }

  /** Returns the address of Stripe's page where customers change or cancel their plan. */
  async portal(userId: string): Promise<string> {
    const customer = await this.stripeCustomerOf(userId);
    const session = await this.stripe.billingPortal.sessions.create({ customer, return_url: `${this.webApp}/billing/portal/return` });
    return session.url;
  }

  /** Only Stripe knows the secret, so a valid signature proves who sent the event. */
  readEvent(body: Buffer, signature = ''): Stripe.Event {
    try {
      return this.stripe.webhooks.constructEvent(body, signature, this.webhookSecret);
    } catch {
      throw new HttpError(400, 'bad_signature', 'This call is not signed by Stripe.');
    }
  }

  /** Acts on an event and records it. Returns false when its customer is not one of our users. */
  async receive(event: Stripe.Event): Promise<boolean> {
    const act = this.actionFor(event);
    if (!act) return true;

    const { id, customer } = event.data.object as { id: string; customer?: string | { id: string } | null };
    const customerId = typeof customer === 'string' ? customer : customer?.id;
    const user = customerId ? await this.findCustomer('stripe_customer_id', customerId) : null;
    // An error here makes Stripe send the event again.
    if (user && customerId) await act(user.id, customerId);

    const { error } = await this.supabase.from('billing_events').upsert(
      { stripe_event_id: event.id, type: event.type, user_id: user?.id ?? null, data: { object: id }, processed: Boolean(user) },
      { onConflict: 'stripe_event_id' },
    );
    if (error) throw error;
    return Boolean(user);
  }

  private actionFor(event: Stripe.Event): ((userId: string, customerId: string) => Promise<void>) | undefined {
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded': {
        const { id } = event.data.object;
        return (userId) => this.addPackCredits(userId, id);
      }
      case 'invoice.paid': {
        const { id } = event.data.object;
        return (userId) => this.addPlanCredits(userId, id);
      }
      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        return (userId, customerId) => this.saveSubscription(userId, customerId);
      default:
        return undefined;
    }
  }

  private async addPackCredits(userId: string, sessionId: string) {
    const session = await this.stripe.checkout.sessions.retrieve(sessionId);
    // Slow methods such as bank transfers finish the checkout first and pay days later.
    if (session.mode !== 'payment' || session.payment_status === 'unpaid') return;

    const packId = session.metadata?.packId;
    if (!isPackId(packId)) throw new Error(`Paid checkout ${sessionId} has no known credit pack`);
    await this.grant(userId, PACKS[packId].credits, 'pack_purchase', sessionId);
  }

  private async addPlanCredits(userId: string, invoiceId: string) {
    const invoice = await this.stripe.invoices.retrieve(invoiceId);
    // A change of plan in the middle of a month also makes an invoice, but no new month.
    if (!['subscription_create', 'subscription_cycle'].includes(invoice.billing_reason ?? '')) return;

    const planId = invoice.lines.data
      .filter((line) => !line.proration)
      .map((line) => planOfPrice(this.prices, line.price?.id))
      .find(Boolean);
    if (!planId) throw new Error(`Paid invoice ${invoiceId} has no known plan`);
    await this.grant(userId, PLANS[planId].creditsPerMonth, 'subscription_renewal', invoiceId);
  }

  private async grant(userId: string, amount: number, reason: CreditReason, paymentId: string) {
    const { error } = await this.supabase.rpc('grant_credits', {
      p_user_id: userId,
      p_amount: amount,
      p_reason: reason,
      p_source: `stripe:${paymentId}`,
    });
    if (error) throw error;
  }

  /** Copies the customer's open subscription, or else the latest one. */
  private async saveSubscription(userId: string, customerId: string) {
    const all = await this.subscriptionsOf(customerId);
    const current = all.find(isOpen) ?? all[0];
    if (!current) return;

    const priceId = current.items.data[0]?.price.id;
    await this.updateUser(userId, {
      subscription: {
        subscriptionId: current.id,
        status: current.status,
        currentPeriodEnd: new Date(current.current_period_end * 1000).toISOString(),
        priceId,
        planId: planOfPrice(this.prices, priceId),
      },
    });
  }

  /** Newest first. */
  private async subscriptionsOf(customer: string) {
    return (await this.stripe.subscriptions.list({ customer, status: 'all', limit: 100 })).data;
  }

  private async checkout(customer: string, mode: 'payment' | 'subscription', price: string, metadata: Record<string, string>) {
    const session = await this.stripe.checkout.sessions.create({
      mode,
      customer,
      line_items: [{ price, quantity: 1 }],
      success_url: `${this.webApp}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${this.webApp}/billing/cancel`,
      metadata,
    });
    if (!session.url) throw new Error(`Checkout ${session.id} has no address`);
    return session.url;
  }

  private async stripeCustomerOf(userId: string): Promise<string> {
    const user = await this.findCustomer('id', userId);
    if (!user) throw new HttpError(404, 'user_not_found', 'We cannot find your profile.');
    if (user.stripe_customer_id) return user.stripe_customer_id;

    // With the same key, two clicks at once get the same customer.
    const created = await this.stripe.customers.create(
      { email: user.email, metadata: { userId } },
      { idempotencyKey: `customer:${userId}` },
    );
    await this.updateUser(userId, { stripe_customer_id: created.id });
    return created.id;
  }

  private async findCustomer(column: 'id' | 'stripe_customer_id', value: string): Promise<Customer | null> {
    const { data, error } = await this.supabase.from('users').select('id, email, stripe_customer_id').eq(column, value).maybeSingle();
    if (error) throw error;
    return data;
  }

  private async updateUser(userId: string, changes: object) {
    const { error } = await this.supabase.from('users').update(changes).eq('id', userId);
    if (error) throw error;
  }
}
