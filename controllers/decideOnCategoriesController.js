const { decideOnCategories } = require('../services/decideOnCategoriesService');
const { spendCredits, checkCredits, InsufficientCreditsError } = require('../services/supabase/creditsService');
const { incrementUserGenerations } = require('../services/supabase/usersService');

// Controller for /agent/decide-on-categories
async function decideOnCategoriesController(req, res, next) {
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const cost = 1;

  try {
    // 1. Check credits
    await checkCredits({ userId, amount: cost });

    // 2. Generate
    const ideas = await decideOnCategories();

    // 3. Deduct and increment on success
    try {
      await spendCredits({ userId, amount: cost, reason: 'image_generation' });
      await incrementUserGenerations(userId, 1);
    } catch (deductErr) {
      console.error('[Decide Categories] Failed to deduct credits:', deductErr.message);
    }

    res.json({ ideas });
  } catch (error) {
    if (error instanceof InsufficientCreditsError) {
      return res.status(402).json({ error: 'Insufficient credits' });
    }
    res.status(500).json({ error: error.message || 'Failed to generate niche/category ideas.' });
  }
}

module.exports = { decideOnCategoriesController };
