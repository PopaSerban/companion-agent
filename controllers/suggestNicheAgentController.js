const { suggestNicheAgent } = require('../agents/suggestNicheAgent');

// Controller for /agent/suggest-niche
async function suggestNicheAgentController(req, res) {
  try {
    const result = await suggestNicheAgent(req.body || {});
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}

module.exports = { suggestNicheAgentController };
