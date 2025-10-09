// routes/storage/storageRoute.js
const express = require('express');
const router = express.Router();
const { listUserFoldersController, listUserSubfoldersAtController } = require('../../controllers/storage/listFoldersController');

// All routes here are protected by global auth middleware in index.js
router.get('/storage/folders', listUserFoldersController);
router.post('/storage/subfolders', listUserSubfoldersAtController);

module.exports = router;
