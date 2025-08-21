// Auth routes: /signup and /login endpoints (controller-based)
const express = require('express');
const router = express.Router();
const { signup, login, changePassword } = require('../../controllers/auth/authController');

// POST /signup
router.post('/signup', signup);

// POST /login
router.post('/login', login);

// POST /change-password
router.post('/change-password', changePassword);

module.exports = router;
