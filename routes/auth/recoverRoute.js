// routes/auth/recoverRoute.js
// Public password recovery endpoints under /api/auth

const express = require('express');
const router = express.Router();
const rateLimit = require('express-rate-limit');
const {
  requestRecovery,
  validateRecoveryToken,
  confirmRecovery,
} = require('../../controllers/auth/passwordRecoveryController');

// Stricter rate limit for recovery endpoints
const recoveryLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests for password recovery. Please try again later.' }
});

router.post('/recover/request', recoveryLimiter, requestRecovery);
router.get('/recover/validate', recoveryLimiter, validateRecoveryToken);
router.post('/recover/confirm', recoveryLimiter, confirmRecovery);

module.exports = router;
