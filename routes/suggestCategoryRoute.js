const express = require('express');
const { suggestCategoryController } = require('../controllers/suggestCategoryController');

const router = express.Router();

// POST /api/suggest-category
router.post('/suggest-category', suggestCategoryController);

module.exports = router;
