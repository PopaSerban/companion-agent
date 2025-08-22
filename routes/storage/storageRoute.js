// routes/storage/storageRoute.js
const express = require('express');
const router = express.Router();
const { listUserFoldersController } = require('../../controllers/storage/listFoldersController');

// GET /api/storage/folders - list immediate subfolders under user's ImageKit root
router.get('/storage/folders', listUserFoldersController);

module.exports = router;
