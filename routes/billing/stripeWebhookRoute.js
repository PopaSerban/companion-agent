const express = require('express');
const router = express.Router();
const { stripeWebhookHandler } = require('../../controllers/billing/stripeWebhookController');

// Use raw body for Stripe signature verification
router.post('/', express.raw({ type: 'application/json' }), stripeWebhookHandler);

module.exports = router;
