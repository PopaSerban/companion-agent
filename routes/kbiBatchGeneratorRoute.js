const express = require('express');
const router = express.Router();
const { kbiBatchGeneratorController } = require('../controllers/kbiBatchGeneratorController');

router.post('/kbi-batch-generator', kbiBatchGeneratorController);

module.exports = router;
