const { generateBookImage } = require('../services/generateBookImageService');

// Controller for the /generate-book-image endpoint
async function generateBookImageController(req, res) {
  const { prompt } = req.body;
  if (!prompt) {
    return res.status(400).json({ error: 'Prompt is required.' });
  }
  try {
    const imageUrl = await generateBookImage(prompt);
    res.json({ imageUrl });
  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to generate image.' });
  }
}

module.exports = { generateBookImageController };
