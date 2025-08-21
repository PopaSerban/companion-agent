// routes/user/userProfileRoute.js
const express = require('express');
const router = express.Router();
const { getMe, updateMe } = require('../../controllers/user/userProfileController');

// All routes here are protected by global auth middleware in index.js
router.get('/me', getMe);
router.patch('/me', updateMe);

module.exports = router;
