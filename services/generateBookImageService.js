const { OpenAI } = require('openai');
const fs = require('fs/promises');
const path = require('path');

// Load environment variables from .env in non-production environments
if (process.env.NODE_ENV !== 'production') {
  require('dotenv').config();
}

// Service to generate a book image using OpenAI's image API
const { COLORING_BOOK_PREPROMPT } = require('../utils/coloringBookPreprompt');

async function generateBookImage(prompt) {
  const openai = new OpenAI({
    apiKey: process.env.OPENAI_API_KEY,
  });

  const model = process.env.OPENAI_IMAGE_MODEL || 'dall-e-3';
  // Combine preprompt with user prompt for best results
  const fullPrompt = `${COLORING_BOOK_PREPROMPT}\n${prompt}`;

  try {
    const response = await openai.images.generate({
      prompt: fullPrompt,
      n: 1,
      size: "1024x1536",
      model
    });
    console.log('OpenAI image API raw response:', JSON.stringify(response, null, 2));
    // Accommodate both response types: b64_json or url
    const image_base64 = response.data?.[0]?.b64_json;
    const imageUrl = response.data?.[0]?.url;
    // Ensure the generated-images folder exists
    const imagesDir = path.join(__dirname, '../generated-images');
    await fs.mkdir(imagesDir, { recursive: true });
    const fileName = `image_${Date.now()}.png`;
    const filePath = path.join(imagesDir, fileName);
    if (image_base64) {
      await fs.writeFile(filePath, Buffer.from(image_base64, 'base64'));
      return { filePath };
    } else if (imageUrl) {
      const axios = require('axios');
      const imgResponse = await axios.get(imageUrl, { responseType: 'arraybuffer' });
      await fs.writeFile(filePath, imgResponse.data);
      return { filePath };
    } else {
      throw new Error('No image data or URL returned from OpenAI. Full response: ' + JSON.stringify(response));
    }
  } catch (error) {
    // Log the error for debugging
    console.error('OpenAI image generation error:', error);
    // Return the error message to the controller
    throw new Error(error.response?.data?.error?.message || error.message || 'Failed to generate image');
  }
}


module.exports = { generateBookImage };
