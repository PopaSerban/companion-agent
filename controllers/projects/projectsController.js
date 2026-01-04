// controllers/projects/projectsController.js
const folderService = require('../../services/imagekit/folderService');
const { findUserById } = require('../../services/supabase/usersService');

async function createProject(req, res, next) {
  try {
    const { projectName } = req.body;
    if (!projectName) {
      return res.status(400).json({ error: 'Project name is required.' });
    }

    const user = req.user;
    const projectPath = await folderService.ensureUserFolderPath(user, [projectName]);

    res.status(201).json({ message: 'Project created successfully.', path: projectPath });
  } catch (err) {
    next(err);
  }
}

async function createSubfolder(req, res, next) {
  try {
    const { projectPath, subfolderName } = req.body;
    if (!projectPath || !subfolderName) {
      return res.status(400).json({ error: 'Project path and subfolder name are required.' });
    }

    const user = req.user;
    const fullPath = await folderService.ensureUserFolderPath(user, [projectPath, subfolderName]);

    res.status(201).json({ message: 'Subfolder created successfully.', path: fullPath });
  } catch (err) {
    next(err);
  }
}

async function listProjects(req, res, next) {
  try {
    const user = req.user;
    const folderTree = await folderService.getOrBuildFolderTree(user);
    const root = folderService.getUserRootFolderName(user);
    
    // Fetch user tags from Supabase
    const userFromDb = await findUserById(user.id);
    const tags = userFromDb?.tags || [];
    
    res.json({
      root: root,
      tree: folderTree,
      tags: tags
    });
  } catch (err) {
    next(err);
  }
}

module.exports = { createProject, createSubfolder, listProjects };
