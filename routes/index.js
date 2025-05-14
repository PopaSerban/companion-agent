// Main API router
const express = require('express');
const router = express.Router();

router.use(require('./generateKdpCoverRoute'));
router.use('/auth', require('./authRoute'));
// ...other routes

module.exports = router;
