import { z } from 'zod';
import type { Prices } from './billing/catalog.ts';

const url = z.string().url();
const flag = z.enum(['true', 'false']).default('false').transform((value) => value === 'true');

const required = z.string().min(1);
const StripeSchema = z.object({
  STRIPE_SECRET_KEY: required,
  STRIPE_WEBHOOK_SECRET: required,
  STRIPE_PRICE_STARTER: required,
  STRIPE_PRICE_PRO: required,
  STRIPE_PRICE_BUSINESS: required,
  STRIPE_PRICE_PACK_SMALL: required,
  STRIPE_PRICE_PACK_MEDIUM: required,
  STRIPE_PRICE_PACK_LARGE: required,
}).transform(({ STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, ...prices }) => (
  { secretKey: STRIPE_SECRET_KEY, webhookSecret: STRIPE_WEBHOOK_SECRET, prices }
));

const EnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(0).default(3000),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'silent']).default('info'),
  SUPABASE_URL: url,
  SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  OPENAI_API_KEY: z.string().min(1),
  OPENAI_TEXT_MODEL: z.string().default('gpt-6-luna'),
  ANTHROPIC_API_KEY: z.string().optional(),
  FAL_KEY: z.string().min(1),
  IMAGEKIT_PUBLIC_KEY: z.string().min(1),
  IMAGEKIT_PRIVATE_KEY: z.string().min(1),
  IMAGEKIT_URL_ENDPOINT: url,
  FRONTEND_URL: url.default('http://localhost:5173'),
  FRONTEND_RESET_URL: url.optional(),
  DISABLE_CORS: flag,
  // How many proxies stand in front of the server. Wrong values let clients fake their IP address.
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
});

export type Config = {
  production: boolean;
  port: number;
  logLevel: string;
  /** The web app's address, or "any" for local development. */
  allowedOrigin: string;
  trustedProxies: number;
  /** Where Stripe sends customers back to. */
  webApp: string;
  /** The page where people choose a new password. */
  resetPage: string;
  supabase: { url: string; anonKey: string; serviceRoleKey: string };
  openAi: { apiKey: string; model: string };
  /** Missing on a server without themed word lists. */
  claudeKey?: string;
  falKey: string;
  imageKit: { publicKey: string; privateKey: string; urlEndpoint: string };
  /** Missing on a server that sells nothing. */
  stripe?: { secretKey: string; webhookSecret: string; prices: Prices };
};

/** Reads the settings once, so a missing one stops the start instead of a later request. */
export function loadConfig(env: NodeJS.ProcessEnv): Config {
  // With a Stripe key, all Stripe settings are needed. Without one, billing is off.
  const stripe = env.STRIPE_SECRET_KEY ? StripeSchema.safeParse(env) : undefined;
  const parsed = EnvSchema.safeParse(env);
  if (!parsed.success || stripe?.error) {
    // Names and reasons only. The values may be secrets.
    const issues = [...(parsed.error?.issues ?? []), ...(stripe?.error?.issues ?? [])];
    const problems = issues.map((issue) => `  ${issue.path.join('.')}: ${issue.message}`);
    throw new Error(`Fix these settings in .env:\n${problems.join('\n')}`);
  }

  const settings = parsed.data;
  const webApp = settings.FRONTEND_URL.replace(/\/$/, '');
  const production = settings.NODE_ENV === 'production';
  if (production && settings.DISABLE_CORS) throw new Error('DISABLE_CORS is for local development only.');

  return {
    production,
    port: settings.PORT,
    logLevel: settings.LOG_LEVEL,
    allowedOrigin: settings.DISABLE_CORS ? 'any' : new URL(settings.FRONTEND_URL).origin,
    trustedProxies: settings.TRUST_PROXY,
    webApp,
    resetPage: settings.FRONTEND_RESET_URL ?? `${webApp}/reset-password`,
    supabase: {
      url: settings.SUPABASE_URL,
      anonKey: settings.SUPABASE_ANON_KEY,
      serviceRoleKey: settings.SUPABASE_SERVICE_ROLE_KEY,
    },
    openAi: { apiKey: settings.OPENAI_API_KEY, model: settings.OPENAI_TEXT_MODEL },
    claudeKey: settings.ANTHROPIC_API_KEY || undefined,
    falKey: settings.FAL_KEY,
    imageKit: {
      publicKey: settings.IMAGEKIT_PUBLIC_KEY,
      privateKey: settings.IMAGEKIT_PRIVATE_KEY,
      urlEndpoint: settings.IMAGEKIT_URL_ENDPOINT,
    },
    stripe: stripe?.data,
  };
}
