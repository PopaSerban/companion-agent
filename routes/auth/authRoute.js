// Auth routes: /signup and /login endpoints (controller-based)
const express = require('express');
const router = express.Router();
const { signup, login } = require('../../controllers/auth/authController');

// POST /signup
router.post('/signup', signup);

// POST /login
router.post('/login', login);


module.exports = router;
