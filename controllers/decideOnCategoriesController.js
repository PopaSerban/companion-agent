const { decideOnCategories } = require('../services/decideOnCategoriesService');

// Controller for /agent/decide-on-categories
async function decideOnCategoriesController(req, res) {
  try {
    const ideas = await decideOnCategories();
    res.json({ ideas });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to generate niche/category ideas.' });
  }
}

module.exports = { decideOnCategoriesController };
