// controllers/dashboard/dashboardController.js
const { getDashboardData } = require('../../services/dashboard/dashboardService');

async function getDashboard(req, res, next) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const dashboardData = await getDashboardData(userId);
    if (!dashboardData) {
      return res.status(404).json({ error: 'User not found' });
    }

    res.json(dashboardData);
  } catch (err) {
    next(err);
  }
}

module.exports = { getDashboard };
