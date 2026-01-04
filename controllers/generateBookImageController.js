const { generateBookImage } = require('../services/generateBookImageService');
const { generateBookImageSchema } = require('../utils/validation');
const { spendCredits, checkCredits, InsufficientCreditsError } = require('../services/supabase/creditsService');
const { incrementUserGenerations } = require('../services/supabase/usersService');

async function generateBookImageController(req, res, next) {
  const parseResult = generateBookImageSchema.safeParse(req.body);
  if (!parseResult.success) {
    // Forward Zod error to error handler
    return next(parseResult.error);
  }
  const { prompt } = parseResult.data;

  const userId = req.user && req.user.id;
  if (!userId) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  // 1. Check credits first
  try {
    await checkCredits({ userId, amount: 1 });
  } catch (error) {
    if (error instanceof InsufficientCreditsError) {
      return res.status(402).json({ error: 'Insufficient credits' });
    }
    return next(error);
  }

  try {
    const result = await generateBookImage(prompt);
    
    // 2. Deduct credits and increment generations on success
    try {
      await spendCredits({ userId, amount: 1, reason: 'image_generation' });
      await incrementUserGenerations(userId, 1);
    } catch (deductErr) {
      console.error('[Book Image] Failed to deduct credits or increment generations:', deductErr.message);
    }

    res.json({ imageUrl: result.filePath });
  } catch (error) {
    next(error);
  }
}

module.exports = { generateBookImageController };
