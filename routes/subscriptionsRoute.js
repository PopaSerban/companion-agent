// Route for /api/subscriptions/:userId
const express = require('express');
const router = express.Router();
const { getSubscriptionDetailsController } = require('../controllers/subscriptionsController');

router.get('/subscriptions/:userId', getSubscriptionDetailsController);

module.exports = router;
