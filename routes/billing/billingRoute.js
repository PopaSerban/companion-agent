const express = require('express');
const {
  createSubscriptionCheckout,
  createCreditPackCheckout,
  createBillingPortalSession,
  updateSubscriptionPlan,
  cancelSubscription,
} = require('../../controllers/billing/billingController');

const router = express.Router();

router.post('/create-subscription', createSubscriptionCheckout);
router.post('/create-credit-pack', createCreditPackCheckout);
router.post('/portal', createBillingPortalSession);
router.post('/update-subscription', updateSubscriptionPlan);
router.post('/cancel-subscription', cancelSubscription);

module.exports = router;
