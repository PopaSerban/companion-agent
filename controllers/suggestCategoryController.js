const { getNicheData } = require('../services/suggestCategoryService');
const { spendCredits, checkCredits, InsufficientCreditsError } = require('../services/supabase/creditsService');
const { incrementUserGenerations } = require('../services/supabase/usersService');

// Controller for /agent/get-niche-data
const { getNicheDataSchema } = require('../utils/validation');

async function getNicheDataController(req, res, next) {
  const parseResult = getNicheDataSchema.safeParse(req.body);
  if (!parseResult.success) {
    return next(parseResult.error);
  }
  const niche = parseResult.data.niche || parseResult.data.query;
  
  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const cost = 1;

  try {
    // 1. Check credits
    await checkCredits({ userId, amount: cost });

    // 2. Generate
    const books = await getNicheData(niche);

    // 3. Deduct and increment on success
    try {
      await spendCredits({ userId, amount: cost, reason: 'image_generation' });
      await incrementUserGenerations(userId, 1);
    } catch (deductErr) {
      console.error('[Niche Data] Failed to deduct credits:', deductErr.message);
    }

    res.json({ books });
  } catch (error) {
    if (error instanceof InsufficientCreditsError) {
      return res.status(402).json({ error: 'Insufficient credits' });
    }
    next(error);
  }
}

module.exports = { getNicheDataController };
