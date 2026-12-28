/** What a customer gets for each price. Stripe holds the amounts of money. */
export const PLANS = {
  starter: { creditsPerMonth: 25, priceSetting: 'STRIPE_PRICE_STARTER' },
  pro: { creditsPerMonth: 100, priceSetting: 'STRIPE_PRICE_PRO' },
  business: { creditsPerMonth: 200, priceSetting: 'STRIPE_PRICE_BUSINESS' },
} as const;

export const PACKS = {
  small: { credits: 40, priceSetting: 'STRIPE_PRICE_PACK_SMALL' },
  medium: { credits: 120, priceSetting: 'STRIPE_PRICE_PACK_MEDIUM' },
  large: { credits: 260, priceSetting: 'STRIPE_PRICE_PACK_LARGE' },
} as const;

export type PlanId = keyof typeof PLANS;
export type PackId = keyof typeof PACKS;
type PriceSetting = (typeof PLANS)[PlanId]['priceSetting'] | (typeof PACKS)[PackId]['priceSetting'];
/** The Stripe price behind each plan and pack. Test and live mode have different ones. */
export type Prices = Record<PriceSetting, string>;

export const planIds = Object.keys(PLANS) as [PlanId, ...PlanId[]];
export const packIds = Object.keys(PACKS) as [PackId, ...PackId[]];
export const isPackId = (id: unknown): id is PackId => packIds.includes(id as PackId);

export const planOfPrice = (prices: Prices, priceId?: string): PlanId | undefined =>
  planIds.find((id) => prices[PLANS[id].priceSetting] === priceId);
