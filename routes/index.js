// Main API router
const express = require('express');
const router = express.Router();

router.use(require('./generateKdpCoverRoute'));
// ...other routes

module.exports = router;
