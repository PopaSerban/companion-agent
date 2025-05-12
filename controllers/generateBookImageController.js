const { generateBookImage } = require('../services/generateBookImageService');

// Controller for the /generate-book-image endpoint
const { generateBookImageSchema } = require('../utils/validation');

async function generateBookImageController(req, res, next) {
  const parseResult = generateBookImageSchema.safeParse(req.body);
  if (!parseResult.success) {
    // Forward Zod error to error handler
    return next(parseResult.error);
  }
  const { prompt } = parseResult.data;
  try {
    const imageUrl = await generateBookImage(prompt);
    res.json({ imageUrl });
  } catch (error) {
    next(error);
  }
}

module.exports = { generateBookImageController };
