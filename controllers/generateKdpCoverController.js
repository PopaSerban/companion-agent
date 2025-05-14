// Controller for /generate-kdp-cover endpoint
const { generateKdpCoverAgent } = require('../agents/generateKdpCoverAgent');

async function generateKdpCoverController(req, res, next) {
  try {
    const result = await generateKdpCoverAgent(req.body);
    res.json(result);
  } catch (error) {
    next(error);
  }
}

module.exports = { generateKdpCoverController };
