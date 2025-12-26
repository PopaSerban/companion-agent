// routes/auth/logoutRoute.js
const express = require('express');
const router = express.Router();
const { logout } = require('../../controllers/auth/logoutController');

// POST /api/auth/logout
router.post('/logout', logout);

module.exports = router;
