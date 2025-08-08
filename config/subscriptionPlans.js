// config/subscriptionPlans.js
// Central place to define available subscription plans and their monthly limits.
// NOTE: Fill actual pricing and limits based on the business doc/chat.
// This module is deliberately simple (CommonJS) so it can be used both in services and controllers.

/**
 * Resource keys used across the app for quota tracking.
 * Add new keys here as new services are quota-metered.
 */
const RESOURCE_KEYS = {
  IMAGE_GENERATIONS: 'image_generations', // single image generations
  BATCH_IMAGE_GENERATIONS: 'batch_image_generations', // batch job generations
  KDP_COVERS: 'kdp_covers', // KDP cover generations
  WORDSEARCH_GENERATIONS: 'wordsearch_generations', // word search puzzles
};

/**
 * Default monthly limits per plan. Replace placeholder values with real ones.
 * remaining = allocated + extraPurchased - used
 */
const plans = {
  // Example free tier (update numbers accordingly)
  free: {
    label: 'Free',
    limits: {
      [RESOURCE_KEYS.IMAGE_GENERATIONS]: 0,
      [RESOURCE_KEYS.BATCH_IMAGE_GENERATIONS]: 0,
      [RESOURCE_KEYS.KDP_COVERS]: 0,
      [RESOURCE_KEYS.WORDSEARCH_GENERATIONS]: 0,
    },
  },
  basic: {
    label: 'Basic',
    limits: {
      [RESOURCE_KEYS.IMAGE_GENERATIONS]: 0,
      [RESOURCE_KEYS.BATCH_IMAGE_GENERATIONS]: 0,
      [RESOURCE_KEYS.KDP_COVERS]: 0,
      [RESOURCE_KEYS.WORDSEARCH_GENERATIONS]: 0,
    },
  },
  pro: {
    label: 'Pro',
    limits: {
      [RESOURCE_KEYS.IMAGE_GENERATIONS]: 0,
      [RESOURCE_KEYS.BATCH_IMAGE_GENERATIONS]: 0,
      [RESOURCE_KEYS.KDP_COVERS]: 0,
      [RESOURCE_KEYS.WORDSEARCH_GENERATIONS]: 0,
    },
  },
  ultrapro: {
    label: 'Ultra Pro',
    limits: {
      [RESOURCE_KEYS.IMAGE_GENERATIONS]: 0,
      [RESOURCE_KEYS.BATCH_IMAGE_GENERATIONS]: 0,
      [RESOURCE_KEYS.KDP_COVERS]: 0,
      [RESOURCE_KEYS.WORDSEARCH_GENERATIONS]: 0,
    },
  },
};

const defaultPlanId = process.env.DEFAULT_PLAN_ID || 'basic';

module.exports = {
  RESOURCE_KEYS,
  plans,
  defaultPlanId,
};
