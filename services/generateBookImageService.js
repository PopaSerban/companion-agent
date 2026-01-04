const { OpenAI } = require('openai');
const fs = require('fs/promises');
const path = require('path');
const { getColoringBookPreprompt } = require('../utils/coloringBookPreprompt');
const { OPENAI_API_KEY, OPENAI_IMAGE_MODEL } = require('../config');
const PATHS = require('../config/paths');
const { sanitizeImage } = require('../middleware/imageMetadataStripper');
const STRIP_AI_METADATA = process.env.STRIP_AI_METADATA !== 'false'; // Default: true

/**
 * Generate a book image using OpenAI's image generation API and save locally
 * @param {string} prompt - The image description
 * @param {string} folderPath - Local folder path to save the image
 * @param {number} index - Image index
 * @param {number} category - Image category (0=kids, 1=mature kids, 2=adults)
 * @returns {Promise<Object>} - Generation result with file path
 */
async function generateBookImage(prompt, folderPath = null, index = null, category = 0) {
  const openai = new OpenAI({
    apiKey: OPENAI_API_KEY,
  });

  const model = OPENAI_IMAGE_MODEL || 'dall-e-3';
  // Combine preprompt with user prompt for best results
  const preprompt = getColoringBookPreprompt(category);
  const fullPrompt = `${preprompt}\n${prompt}`;

  try {
    const response = await openai.images.generate({
      prompt: fullPrompt,
      n: 1,
      size: "1024x1536",
      model
    });

    // Accommodate both response types: b64_json or url
    const image_base64 = response.data?.[0]?.b64_json;
    const imageUrl = response.data?.[0]?.url;
    
    // Prepare file name
    const fileName = index !== null ? `image_${index}.png` : `image_${Date.now()}.png`;
    const imagesDir = folderPath || PATHS.IMAGES;
    const filePath = path.join(imagesDir, fileName);
    
    // Handle image data based on what OpenAI returned
    if (image_base64 || imageUrl) {
      let imageData;
      
      if (image_base64) {
        imageData = image_base64;
      } else if (imageUrl) {
        const axios = require('axios');
        const imgResponse = await axios.get(imageUrl, { responseType: 'arraybuffer' });
        imageData = imgResponse.data;
      }
      
      // Always save locally
      await fs.mkdir(imagesDir, { recursive: true });
      
      if (image_base64) {
        await fs.writeFile(filePath, Buffer.from(image_base64, 'base64'));
      } else {
        await fs.writeFile(filePath, imageData);
      }
      
      // 🔒 STRIP AI METADATA before returning
      if (STRIP_AI_METADATA) {
        try {
          // Uses current time by default - most natural and authentic
          await sanitizeImage(filePath);
          console.log(`[BookImage] Metadata stripped from: ${fileName}`);
        } catch (err) {
          console.error(`[BookImage] Failed to strip metadata from ${fileName}:`, err.message);
        }
      }
      
      return { filePath, fileName };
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
