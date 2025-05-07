// Core dependencies
const fs = require('fs/promises');
const path = require('path');

// Third-party libraries
const { OpenAI } = require('openai');
const { ChatOpenAI } = require('@langchain/openai');
const { StructuredOutputParser } = require('langchain/output_parsers');

// Project modules
const { generateBookImage } = require('../services/generateBookImageService');
const { ImageDescriptionsSchema } = require('../agents/imageDescriptionSchema');
const { getBatchDescriptionGenerationSystemPrompt } = require('../utils/batchDescriptionGenerationPreprompt');
const { upscaleForKDP } = require('../utils/imageProcessing');

// Image Description Generation
/**
 * Generate a list of unique coloring book image descriptions using an LLM.
 * Robustly parses LLM output, with layered fallbacks and detailed errors.
 *
 * @param {string} description - The theme/seed for the image descriptions.
 * @param {number} count - Number of unique descriptions to generate.
 * @returns {Promise<string[]>} Array of descriptions.
 * @throws {Error} If parsing fails or not enough unique descriptions are produced.
 */
async function generateImageDescriptions(description, count = 60) {
  const llm = new ChatOpenAI({
    openAIApiKey: process.env.OPENAI_API_KEY,
    modelName: process.env.OPENAI_MODEL || 'gpt-3.5-turbo',
    temperature: 1
  });
  const parser = StructuredOutputParser.fromZodSchema(ImageDescriptionsSchema);
  const formatInstructions = parser.getFormatInstructions();
  const systemPrompt = getBatchDescriptionGenerationSystemPrompt(count, formatInstructions);
  const userPrompt = `Description: ${description}`;

  // --- LLM Call ---
  const response = await llm.invoke([
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userPrompt }
  ]);
  const rawText = response.content || response.text || response;

  // --- Robust Parsing ---
  let descriptions = null;

  // 1. Try structured parser
  try {
    descriptions = await parser.parse(rawText);
  } catch (err) {
    // 2. Try direct JSON parse
    try {
      descriptions = JSON.parse(rawText);
    } catch {
      // 3. Try extracting first JSON array in text
      const arrayMatch = rawText.match(/\[([\s\S]*)\]/);
      if (arrayMatch) {
        try {
          descriptions = JSON.parse('[' + arrayMatch[1] + ']');
        } catch {}
      }
    }
  }

  // --- Validation ---
  if (!Array.isArray(descriptions)) {
    throw new Error(
      'Failed to parse LLM output as an array of descriptions.\n' +
      'Raw output: ' + rawText
    );
  }
  if (descriptions.length < Math.max(1, Math.floor(count * 0.7))) {
    throw new Error(
      `Failed to generate enough unique descriptions (got ${descriptions.length}, expected ${count}).\n` +
      'Raw output: ' + JSON.stringify(descriptions)
    );
  }
  return descriptions.slice(0, count);
}


/**
 * Validate and normalize batch image generation request input.
 */
function validateBatchRequest(body) {
  const { description, folder, count } = body;
  if (!description) throw new Error('Description is required.');
  if (!folder) throw new Error('Folder is required.');
  let num = parseInt(count, 10);
  if (isNaN(num) || num < 1 || num > 100) num = 60;
  return { description, folder, num };
}

/**
 * Normalize a folder name and get absolute path.
 */
function getNormalizedFolderPath(folder) {
  const folderName = folder.replace(/[^a-zA-Z0-9-_ ]/g, '').replace(/\s+/g, '_');
  const folderPath = path.join(__dirname, '../generated-images', folderName);
  return { folderName, folderPath };
}

/**
 * Generate and save a single coloring book image, then upscale it for KDP.
 * Returns both original and upscaled file paths.
 */
async function generateAndSaveImage(desc, folderPath, index) {
  try {
    // Generate the base image
    const { filePath } = await generateBookImage(desc, folderPath, index + 1);
    const fileName = `image_${index + 1}.png`;

    // Upscale the generated image for KDP
    const inputBuffer = await fs.readFile(filePath);
    const upscaledBuffer = await upscaleForKDP(inputBuffer, { removeWhite: true, whiteThreshold: 160 });
    const upscaledFileName = `upscaled_${fileName}`;
    const upscaledFilePath = path.join(folderPath, upscaledFileName);
    await fs.writeFile(upscaledFilePath, upscaledBuffer);

    return {
      desc,
      file: fileName,
      filePath,
      upscaled: upscaledFileName,
      upscaledPath: upscaledFilePath
    };
  } catch (e) {
    return { desc, error: e.message };
  }
}

// Controller for /generate-batch-images
async function generateBatchImagesController(req, res) {
  try {
    // Input validation & normalization
    let description, folder, num;
    try {
      ({ description, folder, num } = validateBatchRequest(req.body));
    } catch (err) {
      return res.status(400).json({ error: err.message });
    }
    const { folderName, folderPath } = getNormalizedFolderPath(folder);
    await fs.mkdir(folderPath, { recursive: true });
    const descriptions = await generateImageDescriptions(description, num);
    console.log(`[Batch] Generated ${descriptions.length} image descriptions:`, descriptions);
    // Dynamically import p-limit for ESM compatibility
    const { default: pLimit } = await import('p-limit');
    const limit = pLimit(4); // Limit to 4 concurrent image generations (tune as needed)
    const imagePromises = descriptions.map((desc, i) =>
      limit(async () => {
        console.log(`[Batch] Started generating image ${i + 1}/${descriptions.length}: "${desc}"`);
        return await generateAndSaveImage(desc, folderPath, i);
      })
    );
    // Log each image result as it completes
    const results = await Promise.all(imagePromises);
    results.forEach((result, idx) => {
      if (result.error) {
        console.log(`[Batch] Error generating image ${idx+1}: ${result.error}`);
      } else {
        console.log(`[Batch] Generated image ${idx+1}: ${result.filePath}`);
      }
    });
    res.json({ folder: folderName, images: results });

  } catch (error) {
    res.status(500).json({ error: error.message || 'Failed to generate batch images.' });
  }
}

module.exports = { generateBatchImagesController };
