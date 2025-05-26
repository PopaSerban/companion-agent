// Controller for /generate-word-search-puzzles
const { generateWordSearchPuzzles } = require('../services/generateWordSearchPuzzlesService');

/**
 * POST /generate-word-search-puzzles
 * Body: { description: string, puzzles: number, wordsPerPuzzle: number }
 * Returns: { puzzles: Array<{ words: string[] }> }
 */
const { wordSearchSchema } = require('../utils/validation');

async function generateWordSearchPuzzlesController(req, res, next) {
  // Validate input using Zod schema
  const parseResult = wordSearchSchema.safeParse(req.body);
  if (!parseResult.success) {
    return next(parseResult.error);
  }
  const { description, puzzles = 50, wordsPerPuzzle = 20, nsfw = false } = parseResult.data;
  try {
    const result = await generateWordSearchPuzzles(description, puzzles, wordsPerPuzzle, nsfw);
    res.json(result);
  } catch (error) {
    next(error);
  }
}

module.exports = { generateWordSearchPuzzlesController };
