// routes/storage/storageRoute.js
const express = require('express');
const router = express.Router();
const { listUserFoldersController, listUserSubfoldersAtController } = require('../../controllers/storage/listFoldersController');
const { listUserFilesAtController } = require('../../controllers/storage/listFilesController');
const { deleteUserFolderController } = require('../../controllers/storage/deleteFolderController');

// All routes here are protected by global auth middleware in index.js
router.get('/storage/folders', listUserFoldersController);
router.post('/storage/subfolders', listUserSubfoldersAtController);
router.post('/storage/files', listUserFilesAtController);
router.post('/storage/delete-folder', deleteUserFolderController);

module.exports = router;
