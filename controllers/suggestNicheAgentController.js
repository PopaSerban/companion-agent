const { suggestNicheAgent } = require('../agents/suggestNicheAgent');
const { spendCredits, checkCredits, InsufficientCreditsError } = require('../services/supabase/creditsService');
const { incrementUserGenerations } = require('../services/supabase/usersService');

// Controller for /agent/suggest-niche
const { z } = require('zod');

const suggestNicheAgentSchema = z.object({}).passthrough(); // Accept any object

async function suggestNicheAgentController(req, res, next) {
  const parseResult = suggestNicheAgentSchema.safeParse(req.body);
  if (!parseResult.success) {
    return next(parseResult.error);
  }

  const userId = req.user?.id;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  const cost = 1;

  try {
    // 1. Check credits
    await checkCredits({ userId, amount: cost });

    // 2. Generate
    const result = await suggestNicheAgent(parseResult.data);

    // 3. Deduct and increment on success
    try {
      await spendCredits({ userId, amount: cost, reason: 'image_generation' });
      await incrementUserGenerations(userId, 1);
    } catch (deductErr) {
      console.error('[Suggest Niche] Failed to deduct credits:', deductErr.message);
    }

    res.json(result);
  } catch (error) {
    if (error instanceof InsufficientCreditsError) {
      return res.status(402).json({ error: 'Insufficient credits' });
    }
    next(error);
  }
}

module.exports = { suggestNicheAgentController };
