const express = require('express');
const { suggestNicheAgentController } = require('../controllers/suggestNicheAgentController');

const router = express.Router();

// POST /agent/suggest-niche
router.post('/suggest-niche', suggestNicheAgentController);

module.exports = router;
