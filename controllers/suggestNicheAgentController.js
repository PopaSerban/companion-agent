const { suggestNicheAgent } = require('../agents/suggestNicheAgent');

// Controller for /agent/suggest-niche
const { z } = require('zod');

const suggestNicheAgentSchema = z.object({}).passthrough(); // Accept any object

async function suggestNicheAgentController(req, res, next) {
  const parseResult = suggestNicheAgentSchema.safeParse(req.body);
  if (!parseResult.success) {
    return next(parseResult.error);
  }
  try {
    const result = await suggestNicheAgent(parseResult.data);
    res.json(result);
  } catch (error) {
    next(error);
  }
}

module.exports = { suggestNicheAgentController };
