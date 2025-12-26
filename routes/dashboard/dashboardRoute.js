// routes/dashboard/dashboardRoute.js
const express = require('express');
const router = express.Router();
const { getDashboard } = require('../../controllers/dashboard/dashboardController');

// GET /api/dashboard
router.get('/dashboard', getDashboard);

module.exports = router;
