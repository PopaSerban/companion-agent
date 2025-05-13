const { getNicheData } = require('../services/suggestCategoryService');

// Controller for /agent/get-niche-data
const { getNicheDataSchema } = require('../utils/validation');

async function getNicheDataController(req, res, next) {
  const parseResult = getNicheDataSchema.safeParse(req.body);
  if (!parseResult.success) {
    return next(parseResult.error);
  }
  const niche = parseResult.data.niche || parseResult.data.query;
  try {
    const books = await getNicheData(niche);
    res.json({ books });
  } catch (error) {
    next(error);
  }
}

module.exports = { getNicheDataController };
