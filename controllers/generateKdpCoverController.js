// Controller for /generate-kdp-cover endpoint
const { generateKdpCover } = require('../services/kdp/generateKdpCoverService');

async function generateKdpCoverController(req, res, next) {
  try {
    const result = await generateKdpCover(req.body);
    res.json(result);
  } catch (error) {
    next(error);
  }
}

module.exports = { generateKdpCoverController };
