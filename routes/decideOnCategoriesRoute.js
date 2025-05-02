const express = require('express');
const { decideOnCategoriesController } = require('../controllers/decideOnCategoriesController');

const router = express.Router();

// POST /agent/decide-on-categories
router.post('/decide-on-categories', decideOnCategoriesController);

module.exports = router;
