const express = require('express');
const { getNicheDataController } = require('../controllers/getNicheDataController');

const router = express.Router();

// POST /agent/get-niche-data
router.post('/get-niche-data', getNicheDataController);

module.exports = router;
