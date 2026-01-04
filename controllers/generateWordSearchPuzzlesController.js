// Controller for /generate-word-search-puzzles
const { generateWordSearchPuzzles } = require('../services/generateWordSearchPuzzlesService');
const { spendCredits, checkCredits, InsufficientCreditsError } = require('../services/supabase/creditsService');
const { incrementUserGenerations } = require('../services/supabase/usersService');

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
  
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // Cost: 1 credit per puzzle batch
  const cost = 1;

  try {
    // 1. Check credits
    await checkCredits({ userId, amount: cost });

    // 2. Generate
    const result = await generateWordSearchPuzzles(description, puzzles, wordsPerPuzzle, nsfw);

    // 3. Deduct and increment on success
    try {
      await spendCredits({ userId, amount: cost, reason: 'image_generation' });
      await incrementUserGenerations(userId, 1);
    } catch (deductErr) {
      console.error('[Word Search] Failed to deduct credits:', deductErr.message);
    }

    res.json(result);
  } catch (error) {
    if (error instanceof InsufficientCreditsError) {
      return res.status(402).json({ error: 'Insufficient credits' });
    }
    next(error);
  }
}

module.exports = { generateWordSearchPuzzlesController };
