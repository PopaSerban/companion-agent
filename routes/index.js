// Main API router
const express = require('express');
const router = express.Router();

router.use(require('./kdp/generateKdpCoverRoute'));
router.use(require('./subscriptionsRoute'));
router.use('/auth', require('./auth/authRoute'));
// ...other routes

module.exports = router;
