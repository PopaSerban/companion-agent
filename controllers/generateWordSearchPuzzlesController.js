// Controller for /generate-word-search-puzzles
const { generateWordSearchPuzzles } = require('../services/generateWordSearchPuzzlesService');

/**
 * POST /generate-word-search-puzzles
 * Body: { description: string, puzzles: number, wordsPerPuzzle: number }
 * Returns: { puzzles: Array<{ words: string[] }> }
 */
async function generateWordSearchPuzzlesController(req, res) {
  const { description, puzzles = 50, wordsPerPuzzle = 20 } = req.body || {};
  if (!description || typeof description !== 'string' || !description.trim()) {
    return res.status(400).json({ error: 'No description given.' });
  }
  try {
    const result = await generateWordSearchPuzzles(description, puzzles, wordsPerPuzzle);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to generate word search puzzles.' });
  }
}

module.exports = { generateWordSearchPuzzlesController };
