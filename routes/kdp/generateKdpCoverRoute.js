// Route for /api/generate-kdp-cover
const express = require('express');
const router = express.Router();
const { generateKdpCoverController } = require('../../controllers/generateKdpCoverController');

router.post('/generate-kdp-cover', generateKdpCoverController);

module.exports = router;
