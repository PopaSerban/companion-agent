// services/generateAPlusContentService.js
// Service to generate Amazon A+ Content marketing images using product photos

const { generateImageWithNanoBanana } = require('../services/fal/falImageService');
const fs = require('fs/promises');
const path = require('path');
const sharp = require('sharp');
const { resizeToSquare } = require('../utils/imageProcessing');
const { A_PLUS_CONTENT_PREPROMPT } = require('../utils/aPlusContentPrompt');
const PATHS = require('../config/paths');
const { sanitizeImage } = require('../middleware/imageMetadataStripper');
const STRIP_AI_METADATA = process.env.STRIP_AI_METADATA !== 'false'; // Default: true

/**
 * Generates an A+ content marketing image for a product using fal.ai nano-banana
 * 
 * @param {Object} options - Configuration options
 * @param {string} options.productDescription - Description of the product (what to generate in context)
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

  // Build the expert prompt for Amazon KDP A+ content
  const prompt = `${A_PLUS_CONTENT_PREPROMPT}\n\nIMPORTANT: Do NOT generate the actual product (book) in the image. If you must show the product, it must be rendered as a 100% PLAIN WHITE, BLANK book—absolutely NO cover, NO drawing, NO color, NO design, NO writing, NO markings, and NO visible features on the cover or spine. The book must look like a completely blank, featureless, white object. Focus on generating the environment, scene, and context that would sell the product, not the product itself.\n\nProduct Type: ${options.productDescription}\nTarget Market: ${options.niche}\nPlatform: Amazon KDP\n\nGenerate a high-conversion marketing image for this product in a compelling environment that will appeal to the target market. Do NOT include any text in the image.`;
  console.log('[A+ Content] Final prompt sent to fal.ai nano-banana:', prompt);

  // Call fal.ai nano-banana for image generation
  const falResult = await generateImageWithNanoBanana({
    prompt,
    aspectRatio: '1:1',
    resolution: '1K',
    outputFormat: 'png',
    numImages: 1
  });

  if (!falResult.images || falResult.images.length === 0) {
    throw new Error('No image returned from fal.ai nano-banana');
  }

  // Download the image from fal.ai URL
  const axios = require('axios');
  const imageUrl = falResult.images[0].url;
  const imgResp = await axios.get(imageUrl, { responseType: 'arraybuffer' });
  const resultBuffer = Buffer.from(imgResp.data);

  // Prepare directory for saving images
  const subfolder = options.folderName && typeof options.folderName === 'string' ? options.folderName : 'default';
  const targetDir = path.join(PATHS.A_PLUS_CONTENT, subfolder);
  await fs.mkdir(targetDir, { recursive: true });

  try {
    // Save (no resizing)
    const fileName = `a_plus_content_${Date.now()}.png`;
    const filePath = path.join(targetDir, fileName);
    await fs.writeFile(filePath, resultBuffer);
    console.log(`[A+ Content] fal.ai nano-banana generation result saved to: ${filePath}`);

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
