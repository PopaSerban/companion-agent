// config.js
// Centralized configuration and environment variable loading


const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_MODEL = process.env.OPENAI_MODEL || 'gpt-3.5-turbo';
const OPENAI_IMAGE_MODEL = process.env.OPENAI_IMAGE_MODEL || 'dall-e-3';

const STRIPE_SECRET_KEY = process.env.STRIPE_SECRET_KEY;
const STRIPE_WEBHOOK_SECRET = process.env.STRIPE_WEBHOOK_SECRET;
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3001';

const SUPABASE_URL = process.env.SUPABASE_URL;
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY;
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

const STRIPE_PRICE_STARTER = process.env.STRIPE_PRICE_STARTER;
const STRIPE_PRICE_PRO = process.env.STRIPE_PRICE_PRO;
const STRIPE_PRICE_BUSINESS = process.env.STRIPE_PRICE_BUSINESS;
const STRIPE_PRICE_PACK_SMALL = process.env.STRIPE_PRICE_PACK_SMALL;
const STRIPE_PRICE_PACK_MEDIUM = process.env.STRIPE_PRICE_PACK_MEDIUM;
const STRIPE_PRICE_PACK_LARGE = process.env.STRIPE_PRICE_PACK_LARGE;

// Optional GPT-5 model options (not used unless explicitly referenced)
// - Reasoning-capable model (use with Responses API + reasoning settings)
const OPENAI_GPT5_REASONING_MODEL = process.env.OPENAI_GPT5_REASONING_MODEL;
// - Reasoning effort (e.g., 'low' | 'medium' | 'high')
const OPENAI_REASONING_EFFORT = process.env.OPENAI_REASONING_EFFORT || 'medium';
// - Nano (low-latency) model
const OPENAI_GPT5_NANO_MODEL = process.env.OPENAI_GPT5_NANO_MODEL;

// Add other global config as needed

module.exports = {
  SUPABASE_URL,
  SUPABASE_ANON_KEY,
  SUPABASE_SERVICE_ROLE_KEY,
  OPENAI_API_KEY,
  OPENAI_MODEL,
  OPENAI_IMAGE_MODEL,
  OPENAI_GPT5_REASONING_MODEL,
  OPENAI_REASONING_EFFORT,
  OPENAI_GPT5_NANO_MODEL,
  STRIPE_SECRET_KEY,
  STRIPE_WEBHOOK_SECRET,
  FRONTEND_URL,
  STRIPE_PRICE_STARTER,
  STRIPE_PRICE_PRO,
  STRIPE_PRICE_BUSINESS,
  STRIPE_PRICE_PACK_SMALL,
  STRIPE_PRICE_PACK_MEDIUM,
  STRIPE_PRICE_PACK_LARGE,
};
