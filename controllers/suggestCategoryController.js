const { getNicheData } = require('../services/suggestCategoryService');

// Controller for /agent/get-niche-data
async function getNicheDataController(req, res) {
  try {
    const niche = req.body.niche || req.body.query;
    if (!niche || typeof niche !== 'string') {
      return res.status(400).json({ error: 'Missing or invalid niche parameter' });
    }
    const books = await getNicheData(niche);
    res.json({ books });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to get niche data.' });
  }
}

module.exports = { getNicheDataController };
