// controllers/subscriptionsController.js
const { getSubscriptionViewByUserId } = require('../services/mongoDb/subscriptionsService');

async function getSubscriptionDetailsController(req, res, next) {
  try {
    const { userId } = req.params;
    const view = await getSubscriptionViewByUserId(userId);
    res.json(view);
  } catch (err) {
    if (err && /Invalid userId/.test(err.message)) {
      res.status(400).json({ error: 'Invalid userId' });
      return;
    }
    next(err);
  }
}

module.exports = { getSubscriptionDetailsController };
