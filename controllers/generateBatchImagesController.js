// Core dependencies
const fs = require('fs/promises');
const path = require('path');

// Third-party libraries
const { ChatOpenAI } = require('@langchain/openai');
const { StructuredOutputParser } = require('langchain/output_parsers');

// Project modules
const { generateBookImage } = require('../services/generateBookImageService');
const { ImageDescriptionsSchema } = require('../agents/imageDescriptionSchema');
const { getBatchDescriptionGenerationSystemPrompt } = require('../utils/batchDescriptionGenerationPreprompt');
const { upscaleForKDP } = require('../utils/imageProcessing');
const { batchImagesSchema } = require('../utils/validation');

// Constants
const MAX_CONCURRENT_GENERATIONS = 4;
const MAX_RETRY_ATTEMPTS = 2;
const DEFAULT_IMAGE_COUNT = 60;
const VALID_CATEGORIES = [0, 1, 2];
const GENERATED_IMAGES_DIR = path.join(__dirname, '../generated-images');

// Custom Errors
class ImageGenerationError extends Error {
  constructor(message, originalError = null) {
    super(message);
    this.name = 'ImageGenerationError';
    this.originalError = originalError;
  }
}

class DescriptionGenerationError extends Error {
  constructor(message, originalError = null) {
    super(message);
    this.name = 'DescriptionGenerationError';
    this.originalError = originalError;
  }
}

/**
 * Generate a list of unique coloring book image descriptions using an LLM.
 * Implements retry logic and robust error handling.
 *
 * @param {string} description - The theme/seed for the image descriptions.
 * @param {number} [count=60] - Number of unique descriptions to generate.
 * @param {number} [category=0] - Category of the coloring book (0=kids, 1=mature kids, 2=adults).
 * @returns {Promise<string[]>} Array of descriptions.
 * @throws {DescriptionGenerationError} If description generation fails after retries.
 */
async function generateImageDescriptions(description, count = DEFAULT_IMAGE_COUNT, category = 0) {
  const llm = new ChatOpenAI({
    openAIApiKey: process.env.OPENAI_API_KEY,
    modelName: process.env.OPENAI_MODEL || 'gpt-3.5-turbo',
    temperature: 1,
    maxRetries: 2,
  });

  const parser = StructuredOutputParser.fromZodSchema(ImageDescriptionsSchema);
  const formatInstructions = parser.getFormatInstructions();
  const systemPrompt = getBatchDescriptionGenerationSystemPrompt(count, formatInstructions, category);
  const userPrompt = `Description: ${description}`;

  let lastError;
  
  for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt++) {
    try {
      const response = await llm.invoke([
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]);
      
      const rawText = response.content || response.text || response;
      const descriptions = await parseLLMOutput(rawText, parser);
      
      // Validate we got enough descriptions
      if (descriptions.length >= Math.max(1, Math.floor(count * 0.7))) {
        return descriptions.slice(0, count);
      }
      
      throw new Error(`Insufficient unique descriptions: ${descriptions.length}/${count}`);
      
    } catch (error) {
      lastError = error;
      console.warn(`Attempt ${attempt} failed:`, error.message);
      if (attempt < MAX_RETRY_ATTEMPTS) {
        // Exponential backoff
        await new Promise(resolve => setTimeout(resolve, 1000 * Math.pow(2, attempt)));
      }
    }
  }
  
  throw new DescriptionGenerationError(
    `Failed to generate descriptions after ${MAX_RETRY_ATTEMPTS} attempts`,
    lastError
  );
}

/**
 * Parse LLM output with multiple fallback strategies.
 * @private
 */
async function parseLLMOutput(rawText, parser) {
  // 1. Try structured parser
  try {
    return await parser.parse(rawText);
  } catch (err) {
    // 2. Try direct JSON parse
    try {
      const parsed = JSON.parse(rawText);
      return Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      // 3. Try extracting first JSON array in text
      const arrayMatch = rawText.match(/\[([\s\S]*?)\]/);
      if (arrayMatch) {
        try {
          return JSON.parse(arrayMatch[0]);
        } catch {}
      }
      // 4. Fallback to splitting by newline and filtering
      return rawText
        .split('\n')
        .map(line => line.trim())
        .filter(line => line.length > 0);
    }
  }
}


/**
 * Normalize a folder name and get absolute path.
 * @param {string} folder - The folder name to normalize.
 * @returns {{folderName: string, folderPath: string}} Normalized folder info.
 */
function getNormalizedFolderPath(folder) {
  const folderName = folder
    .replace(/[^\w\s-]/g, '') // Remove special chars
    .trim()
    .replace(/\s+/g, '_') // Replace spaces with underscores
    .toLowerCase();
    
  const folderPath = path.join(GENERATED_IMAGES_DIR, folderName);
  return { folderName, folderPath };
}

/**
 * Generate and save a single coloring book image, then upscale it for KDP.
 * Implements retry logic for robustness.
 *
 * @param {string} desc - Image description.
 * @param {string} folderPath - Path to save the image.
 * @param {number} index - Image index.
 * @param {number} [category=0] - Image category.
 * @returns {Promise<Object>} Image generation result.
 * @throws {ImageGenerationError} If image generation fails after retries.
 */
async function generateAndSaveImage(desc, folderPath, index, category = 0) {
  const fileName = `image_${index + 1}.png`;
  let lastError;
  
  for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt++) {
    try {
      // Generate the base image
      const { filePath } = await generateBookImage(desc, folderPath, index + 1, category);
      
      // Upscale the generated image for KDP
      const inputBuffer = await fs.readFile(filePath);
      const upscaledBuffer = await upscaleForKDP(inputBuffer, { 
        removeWhite: true, 
        whiteThreshold: 160 
      });
      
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
      
    } catch (error) {
      lastError = error;
      console.warn(`Attempt ${attempt} failed for image ${index + 1}:`, error.message);
      if (attempt < MAX_RETRY_ATTEMPTS) {
        await new Promise(resolve => setTimeout(resolve, 1000 * attempt));
      }
    }
  }
  
  throw new ImageGenerationError(
    `Failed to generate image after ${MAX_RETRY_ATTEMPTS} attempts`,
    lastError
  );
}

/**
 * Process a batch of image descriptions in parallel with concurrency control.
 * @private
 */
async function processImageBatch(descriptions, folderPath, category) {
  // Use dynamic import for ESM compatibility
  const { default: pLimit } = await import('p-limit');
  const limit = pLimit(MAX_CONCURRENT_GENERATIONS);
  
  return Promise.all(descriptions.map((desc, i) => 
    limit(async () => {
      const requestId = `img-${i + 1}`;
      try {
        console.log(`[${requestId}] Processing: "${desc}"`);
        const result = await generateAndSaveImage(desc, folderPath, i, category);
        console.log(`[${requestId}] Generated: ${result.filePath}`);
        return result;
      } catch (error) {
        console.error(`[${requestId}] Error:`, error.message);
        return { 
          desc, 
          error: error.message,
          stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
          requestId
        };
      }
    })
  ));
}

/**
 * Controller for /generate-batch-images
 * Handles batch image generation with validation and error handling.
 */
async function generateBatchImagesController(req, res, next) {
  const startTime = Date.now();
  let requestId = req.id || `req-${Math.random().toString(36).substr(2, 9)}`;
  
  try {
    // Input validation & normalization
    const parseResult = batchImagesSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: parseResult.error.format(),
        requestId
      });
    }

    const { description, folder, count, category } = parseResult.data;
    const imageCount = count || DEFAULT_IMAGE_COUNT;
    const categoryId = VALID_CATEGORIES.includes(category) ? category : 0;
    
    // Log request
    console.log(`[${requestId}] Starting batch generation`, {
      description: description.substring(0, 50) + (description.length > 50 ? '...' : ''),
      folder,
      imageCount,
      categoryId,
      timestamp: new Date().toISOString()
    });

    // Create output directory
    const { folderName, folderPath } = getNormalizedFolderPath(folder);
    await fs.mkdir(folderPath, { recursive: true });
    
    // Generate descriptions
    const descriptions = await generateImageDescriptions(description, imageCount, categoryId);
    console.log(`[${requestId}] Generated ${descriptions.length} descriptions`);
    
    // Process images in parallel with concurrency control
    const results = await processImageBatch(descriptions, folderPath, categoryId);
    
    // Calculate success/failure stats
    const successful = results.filter(r => !r.error).length;
    const failed = results.length - successful;
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);
    
    // Log completion
    console.log(`[${requestId}] Batch completed in ${duration}s`, {
      successful,
      failed,
      folder: folderName,
      duration: `${duration}s`
    });
    
    // Respond with results
    res.json({
      requestId,
      folder: folderName,
      generated: successful,
      failed,
      total: results.length,
      duration: `${duration}s`,
      images: results,
      timestamp: new Date().toISOString()
    });
    
  } catch (error) {
    const errorId = `err-${Math.random().toString(36).substr(2, 6)}`;
    console.error(`[${requestId}] [${errorId}] Batch generation failed:`, error);
    
    // Enhanced error response
    const errorResponse = {
      error: 'Batch generation failed',
      message: error.message,
      errorId,
      requestId,
      timestamp: new Date().toISOString(),
      ...(process.env.NODE_ENV === 'development' && {
        stack: error.stack,
        details: error.originalError ? error.originalError.message : undefined
      })
    };
    
    // Set appropriate status code
    const statusCode = error instanceof DescriptionGenerationError || 
                     error instanceof ImageGenerationError ? 422 : 500;
    
    res.status(statusCode).json(errorResponse);
  }
}

module.exports = { generateBatchImagesController };
