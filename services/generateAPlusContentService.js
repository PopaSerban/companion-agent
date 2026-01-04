// services/generateAPlusContentService.js
// Service to generate Amazon A+ Content marketing images using product photos

const { OpenAI } = require('openai');
const fs = require('fs/promises');
const path = require('path');
const sharp = require('sharp');
const { resizeToSquare } = require('../utils/imageProcessing');
const { A_PLUS_CONTENT_PREPROMPT } = require('../utils/aPlusContentPrompt');
const { OPENAI_API_KEY, OPENAI_IMAGE_MODEL } = require('../config');
const PATHS = require('../config/paths');
const { sanitizeImage } = require('../middleware/imageMetadataStripper');
const STRIP_AI_METADATA = process.env.STRIP_AI_METADATA !== 'false'; // Default: true

/**
 * Generates an A+ content marketing image for a product using OpenAI's DALL-E
 * 
 * @param {Buffer} productImageBuffer - Buffer of the original product image
 * @param {Object} options - Configuration options
 * @param {string} options.productDescription - Description of the product (what to extract from the image)
 * @param {string} options.niche - Target market niche for the product
 * @param {string} options.folderName - Subfolder name to save images in (within a-plus-content folder)
 * @returns {Promise<Object>} Object containing the file path of the generated image
 */
async function generateAPlusContentImage(options) {
  // Validate required options
  if (!options.productDescription) {
    throw new Error('Product description is required');
  }
  if (!options.niche) {
    throw new Error('Target market niche is required');
  }

  // Initialize OpenAI client
  const openai = new OpenAI({
    apiKey: OPENAI_API_KEY,
  });

  // Prepare directory for saving images
  const subfolder = options.folderName && typeof options.folderName === 'string' ? options.folderName : 'default';
  const targetDir = path.join(PATHS.A_PLUS_CONTENT, subfolder);
  await fs.mkdir(targetDir, { recursive: true });

  try {

    // Build the expert prompt for Amazon KDP A+ content
    const prompt = `${A_PLUS_CONTENT_PREPROMPT}\n\nIMPORTANT: Do NOT generate the actual product (book) in the image. If you must show the product, it must be rendered as a 100% PLAIN WHITE, BLANK book—absolutely NO cover, NO drawing, NO color, NO design, NO writing, NO markings, and NO visible features on the cover or spine. The book must look like a completely blank, featureless, white object. Focus on generating the environment, scene, and context that would sell the product, not the product itself.\n\nProduct Type: ${options.productDescription}\nTarget Market: ${options.niche}\nPlatform: Amazon KDP\n\nGenerate a high-conversion marketing image for this product in a compelling environment that will appeal to the target market. Do NOT include any text in the image.`;
    console.log('[A+ Content] Final prompt sent to OpenAI:', prompt);

    // Send prompt-only request to OpenAI image generation API
    const axios = require('axios');
    const model = OPENAI_IMAGE_MODEL || 'gpt-image-1';
    let response;
    try {
      response = await axios.post(
        'https://api.openai.com/v1/images/generations',
        {
          prompt,
          n: 1,
          size: '1024x1024',
          model
        },
        {
          headers: {
            'Authorization': `Bearer ${OPENAI_API_KEY}`,
            'Content-Type': 'application/json'
          }
        }
      );
    } catch (err) {
      console.error('[A+ Content] OpenAI image generation API error:', err.response?.data || err.message);
      throw new Error('OpenAI image generation failed: ' + (err.response?.data?.error?.message || err.message));
    }

    let resultBuffer;
    if (response.data?.data?.[0]?.b64_json) {
      resultBuffer = Buffer.from(response.data.data[0].b64_json, 'base64');
    } else if (response.data?.data?.[0]?.url) {
      const imgResp = await axios.get(response.data.data[0].url, { responseType: 'arraybuffer' });
      resultBuffer = Buffer.from(imgResp.data);
    } else {
      console.error('[A+ Content] Full OpenAI API response (no image found):', JSON.stringify(response.data, null, 2));
      throw new Error('No image data returned from OpenAI.');
    }

    // Save (no resizing)
    const fileName = `a_plus_content_${Date.now()}.png`;
    const filePath = path.join(targetDir, fileName);
    await fs.writeFile(filePath, resultBuffer);
    console.log(`[A+ Content] OpenAI generation result saved to: ${filePath}`);

    // 🔒 STRIP AI METADATA before returning
    if (STRIP_AI_METADATA) {
      try {
        // Uses current time by default - most natural and authentic
        await sanitizeImage(filePath);
        console.log(`[A+ Content] Metadata stripped from: ${fileName}`);
      } catch (err) {
        console.error(`[A+ Content] Failed to strip metadata from ${fileName}:`, err.message);
      }
    }

    return {
      filePath,
      prompt
    };

  } catch (error) {
    // Log the error for debugging (same pattern as generateBookImageService)
    console.error('[A+ Content] Image processing error:', error);
    // Return the error message to the controller
    throw new Error(error.response?.data?.error?.message || error.message || 'Failed to process A+ content image');
  }
}

/**
 * Generates the marketing prompt for A+ content by combining the template with 
 * specific product information
 * 
 * @param {string} productDescription - Description of the product
 * @param {string} niche - Target market niche
 * @returns {string} Complete prompt for documentation/logging purposes
 */
function generateMarketingPrompt(productDescription, niche) {
  // This prompt is now just for documentation purposes
  const customPrompt = `
Product Description: ${productDescription}
Target Market: ${niche}

Note: The actual product image was directly used without AI image generation.
`;

  return customPrompt;
}

module.exports = { generateAPlusContentImage };
