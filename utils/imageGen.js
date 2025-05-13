const { OpenAI } = require('openai');
const { OPENAI_API_KEY, OPENAI_IMAGE_MODEL } = require('../config');

async function generateImage({ prompt, model = OPENAI_IMAGE_MODEL, count = 2, resolution = '1024x1536', aspect }) {
  const openai = new OpenAI({ apiKey: OPENAI_API_KEY });
  try {
    const response = await openai.images.generate({
      prompt,
      n: count,
      size: resolution, // '1024x1536' is portrait, suitable for book covers
      model,
    });
    console.log('[IMAGE GEN] OpenAI image API response:', JSON.stringify(response, null, 2));
    if (!response || !response.data || !Array.isArray(response.data)) {
      console.error('[IMAGE GEN] No data in OpenAI image API response:', response);
      return [];
    }
    // Return the full image objects so the caller can handle url and b64_json
    return response.data;
  } catch (err) {
    console.error('[IMAGE GEN] Error from OpenAI image API:', err);
    return [];
  }
}

module.exports = { generateImage };
