// routes/images/imagesRoute.js
const express = require('express');
const router = express.Router();
const { listAllImages, moveImage, addTags, removeTags } = require('../../controllers/images/imagesController');

// GET /api/images
router.get('/images', listAllImages);

// POST /api/images/move
router.post('/images/move', moveImage);

// POST /api/images/tags (add tags)
router.post('/images/tags', addTags);

// DELETE /api/images/tags (remove tags)
router.delete('/images/tags', removeTags);

module.exports = router;
