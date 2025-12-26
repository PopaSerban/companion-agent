const { generateBookImage } = require('../services/generateBookImageService');
const { generateBookImageSchema } = require('../utils/validation');
const { spendCredits, InsufficientCreditsError } = require('../services/supabase/creditsService');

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

  try {
    await spendCredits({ userId, amount: 1, reason: 'image_generation' });
  } catch (error) {
    if (error instanceof InsufficientCreditsError) {
      return res.status(402).json({ error: 'Insufficient credits' });
    }
    return next(error);
  }

  try {
    const imageUrl = await generateBookImage(prompt);
    res.json({ imageUrl });
  } catch (error) {
    next(error);
  }
}

module.exports = { generateBookImageController };
