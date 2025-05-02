const { suggestCategory } = require('../services/suggestCategoryService');

// Controller for the /api/suggest-category endpoint
async function suggestCategoryController(req, res) {
  const { query } = req.body;
  if (!query) {
    return res.status(400).json({ error: 'Query is required.' });
  }
  try {
    const books = await suggestCategory(query);
    res.json({ books });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to fetch category suggestions.' });
  }
}

module.exports = { suggestCategoryController };
