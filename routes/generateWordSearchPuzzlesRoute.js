// Route for /generate-word-search-puzzles
const express = require('express');
const router = express.Router();
const { generateWordSearchPuzzlesController } = require('../controllers/generateWordSearchPuzzlesController');

router.post('/generate-word-search-puzzles', generateWordSearchPuzzlesController);

module.exports = router;
