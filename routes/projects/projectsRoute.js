// routes/projects/projectsRoute.js
const express = require('express');
const router = express.Router();
const { createProject, createSubfolder, listProjects } = require('../../controllers/projects/projectsController');

// POST /api/projects
router.post('/projects', createProject);

// POST /api/projects/subfolder
router.post('/projects/subfolder', createSubfolder);

// GET /api/projects
router.get('/projects', listProjects);

module.exports = router;
