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
const batchImageUploadService = require('../services/imagekit/batchImageUploadService');
const PATHS = require('../config/paths');
const { ensureFolderPath, getUserRootFolderName } = require('../services/imagekit/folderService');
const { upsertGenerationByUserAndFolder } = require('../services/supabase/generationsService');
const { spendCredits, checkCredits, InsufficientCreditsError } = require('../services/supabase/creditsService');
const { incrementUserGenerations } = require('../services/supabase/usersService');
const { sanitizeImage } = require('../middleware/imageMetadataStripper');

// Constants
const MAX_CONCURRENT_GENERATIONS = 4;
const MAX_RETRY_ATTEMPTS = 2;
const DEFAULT_IMAGE_COUNT = 60;
const USE_IMAGEKIT = process.env.USE_IMAGEKIT === 'true' || false;
const SAVE_LOCALLY = process.env.SAVE_LOCALLY !== 'false';
const STRIP_AI_METADATA = process.env.STRIP_AI_METADATA !== 'false'; // Default: true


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
  let result;
  // 1. Try structured parser
  try {
    result = await parser.parse(rawText);
  } catch (err) {
    // 2. Try direct JSON parse
    try {
      const parsed = typeof rawText === 'string' ? JSON.parse(rawText) : rawText;
      result = Array.isArray(parsed) ? parsed : [parsed];
    } catch {
      // 3. Try extracting first JSON array in text
      const text = typeof rawText === 'string' ? rawText : String(rawText);
      const arrayMatch = text.match(/\[([\s\S]*?)\]/);
      if (arrayMatch) {
        try {
          result = JSON.parse(arrayMatch[0]);
        } catch {
          result = null;
        }
      }
      // 4. Fallback to splitting by newline and filtering
      if (!result) {
        result = text
          .split('\n')
          .map(line => line.trim())
          .filter(line => line.length > 0);
      }
    }
  }

  // Normalize to string[]
  return (Array.isArray(result) ? result : [result])
    .map(item => (typeof item === 'string' ? item : JSON.stringify(item)))
    .map(s => s.trim())
    .filter(s => s.length > 0);
}


/**
 * Normalize a folder name and get absolute path.
 * @param {string} folder - The folder name to normalize.
 * @returns {Promise<{folderName: string, folderPath: string}>} Normalized folder info.
 */
async function getNormalizedFolderPath(folder) {
  const folderName = folder
    .replace(/[^\w\s-]/g, '') // Remove special chars
    .trim()
    .replace(/\s+/g, '_') // Replace spaces with underscores
    .toLowerCase();
    
  const folderPath = path.join(PATHS.IMAGES, 'batch', folderName);
  
  try {
    // Ensure the directory exists
    await fs.mkdir(path.dirname(folderPath), { recursive: true });
  } catch (error) {
    console.error('Error creating directory:', error);
    throw error;
  }
  
  return { folderName, folderPath };
}

/**
 * Generate and save a single coloring book image, then upscale it for KDP.
 * Implements retry logic for robustness.
 * Always saves locally, upscales, and then uploads only the upscaled image to ImageKit.
 *
 * @param {string} desc - Image description.
 * @param {string} folderPath - Path to save the image.
 * @param {number} index - Image index.
 * @param {number} [category=0] - Image category.
 * @param {string} [imageKitFolder=null] - ImageKit folder name.
 * @param {string[]} [tags=[]] - Optional tags to add to the image.
 * @returns {Promise<Object>} Image generation result.
 * @throws {ImageGenerationError} If image generation fails after retries.
 */
async function generateAndSaveImage(desc, folderPath, index, category = 0, imageKitFolder = null, tags = []) {
  const fileName = `image_${index + 1}.png`;
  let lastError;
  
  for (let attempt = 1; attempt <= MAX_RETRY_ATTEMPTS; attempt++) {
    try {
      // Always generate and save the base image locally, regardless of SAVE_LOCALLY setting
      const imageResult = await generateBookImage(desc, folderPath, index + 1, category);
      
      // Initialize result object
      const result = {
        desc,
        file: fileName,
        filePath: imageResult.filePath,
        imagekit: null
      };
      
      // Upscale the generated image for KDP
      const inputBuffer = await fs.readFile(imageResult.filePath);
      const upscaledBuffer = await upscaleForKDP(inputBuffer, { 
        removeWhite: true, 
        whiteThreshold: 160 
      });
      
      const upscaledFileName = `upscaled_${fileName}`;
      const upscaledFilePath = path.join(folderPath, upscaledFileName);
      await fs.writeFile(upscaledFilePath, upscaledBuffer);
      
      result.upscaled = upscaledFileName;
      result.upscaledPath = upscaledFilePath;
      
      // 🔒 STRIP AI METADATA from upscaled image before upload
      if (STRIP_AI_METADATA) {
        try {
          // Uses current time by default - most natural and authentic
          await sanitizeImage(upscaledFilePath);
          console.log(`[BatchImages] Metadata stripped from: ${upscaledFileName}`);
        } catch (err) {
          console.error(`[BatchImages] Failed to strip metadata from ${upscaledFileName}:`, err.message);
        }
      }
      
      // If using ImageKit, upload ONLY the upscaled version
      if (USE_IMAGEKIT && imageKitFolder) {
        const upscaledUploadResult = await batchImageUploadService.saveAndUploadImage(
          upscaledBuffer,
          imageKitFolder,
          upscaledFileName,
          tags
        );
        
        result.imagekit = {
          upscaled: {
            url: upscaledUploadResult.url,
            thumbnailUrl: upscaledUploadResult.thumbnailUrl,
            fileId: upscaledUploadResult.fileId
          }
        };
      }

      return result;
      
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
async function processImageBatch(descriptions, folderPath, category, imageKitFolder = null, tags = []) {
  // Use dynamic import for ESM compatibility
  const { default: pLimit } = await import('p-limit');
  const limit = pLimit(MAX_CONCURRENT_GENERATIONS);
  
  return Promise.all(descriptions.map((desc, i) => 
    limit(async () => {
      const requestId = `img-${i + 1}`;
      try {
        console.log(`[${requestId}] Processing: "${desc}"`);
        const result = await generateAndSaveImage(desc, folderPath, i, category, imageKitFolder, tags);
        
        // Log appropriate messages for the workflow
        console.log(`[${requestId}] Generated locally: ${result.filePath}`);
        console.log(`[${requestId}] Upscaled locally: ${result.upscaledPath}`);
        
        if (result.imagekit && result.imagekit.upscaled) {
          console.log(`[${requestId}] Uploaded upscaled image to ImageKit: ${result.imagekit.upscaled.url}`);
        }
        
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
  let requestId = req.id || `req-${Math.random().toString(36).slice(2, 11)}`;
  let userId = null;
  
  try {
    // Auth middleware attaches req.user; require an authenticated user for credit spending
    if (req.user && req.user.id) {
      userId = req.user.id;
    }
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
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
    const categoryId = Number.isInteger(category) ? category : 0;

    // 1. Check credits first
    try {
      await checkCredits({ userId, amount: imageCount });
    } catch (error) {
      if (error instanceof InsufficientCreditsError) {
        return res.status(402).json({
          error: 'Insufficient credits',
          required: imageCount,
        });
      }
      return next(error);
    }
    
    // Log request
    console.log(`[${requestId}] Starting batch generation`, {
      description: description.substring(0, 50) + (description.length > 50 ? '...' : ''),
      folder,
      imageCount,
      categoryId,
      timestamp: new Date().toISOString()
    });

    // Create output directory
    const { folderName, folderPath } = await getNormalizedFolderPath(folder);
    await fs.mkdir(folderPath, { recursive: true });
    
    // Create ImageKit per-user folder if enabled and user is authenticated
    let imageKitFolder = null; // absolute ImageKit path e.g. '/u_<id>/batch/<folder>'
    let logicalFolderPath = folderName; // default logical path when not using ImageKit
    if (USE_IMAGEKIT && userId) {
      const userRoot = getUserRootFolderName({ id: userId }); // 'u_<id>'
      
      // If folder is provided, use '/u_<id>/batch/<folder>', else use '/u_<id>'
      const segments = folder ? [userRoot, 'batch', folderName] : [userRoot];
      const absolutePath = await ensureFolderPath(segments);
      
      imageKitFolder = absolutePath;
      logicalFolderPath = folder ? `batch/${folderName}` : '/';
      console.log(`Ensured ImageKit folder: ${absolutePath} (logical: ${logicalFolderPath})`);
    } else if (USE_IMAGEKIT && !userId) {
      console.warn('ImageKit upload requested but user is unauthenticated; skipping ImageKit upload.');
    }
    
    // Generate descriptions
    const descriptions = await generateImageDescriptions(description, imageCount, categoryId);
    console.log(`[${requestId}] Generated ${descriptions.length} descriptions`);
    
    // Process images in parallel with concurrency control
    const results = await processImageBatch(descriptions, folderPath, categoryId, imageKitFolder, ['drawing']);
    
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
    
    // 3. Deduct credits and increment generations on success
    try {
      await spendCredits({ userId, amount: successful, reason: 'image_generation' });
      await incrementUserGenerations(userId, successful);
      console.log(`[${requestId}] Deducted ${successful} credits and incremented generations`);
    } catch (deductErr) {
      console.error(`[${requestId}] Failed to deduct credits or increment generations:`, deductErr.message);
    }

    // Persist minimal generation document for user history (non-blocking best-effort)
    try {
      const pairs = results
        .map((r, i) => ({ url: r && r.imagekit && r.imagekit.upscaled && r.imagekit.upscaled.url, desc: descriptions[i] }))
        .filter(p => !!p.url);
      const imageUrls = pairs.map(p => p.url);
      const usedDescriptions = pairs.map(p => p.desc);

      const generationDoc = {
        userId,
        folderName: folder ? folderName : 'root',
        folderPath: (USE_IMAGEKIT && imageKitFolder) ? (folder ? `batch/${folderName}` : '/') : (folder ? folderName : 'root'),
        descriptions: usedDescriptions,
        imageUrls,
        generationType: 'bookImages'
      };

      console.log(`[${requestId}] DB persist attempt`, {
        userId: generationDoc.userId,
        folderName: generationDoc.folderName,
        folderPath: generationDoc.folderPath,
        descCount: generationDoc.descriptions.length,
        imageUrlCount: generationDoc.imageUrls.length
      });

      await upsertGenerationByUserAndFolder(generationDoc);
      console.log(`[${requestId}] Persisted generation document`);
    } catch (dbErr) {
      console.warn(`[${requestId}] Skipped DB persistence`, {
        message: dbErr && dbErr.message,
        code: dbErr && dbErr.code,
        name: dbErr && dbErr.name,
        stack: process.env.NODE_ENV === 'development' ? dbErr.stack : undefined
      });
    }
    
    // Respond with results
      res.json({
        requestId,
        folder: folderName,
        generated: successful,
        failed,
        total: results.length,
        duration: `${duration}s`,
        storage: {
          local: SAVE_LOCALLY ? { folderPath, folderName } : null,
          imageKit: USE_IMAGEKIT ? (imageKitFolder ? { absolutePath: imageKitFolder, logicalPath: `batch/${folderName}` } : null) : null
        },
        images: results,
        timestamp: new Date().toISOString()
      });
    
  } catch (error) {
    const errorId = `err-${Math.random().toString(36).slice(2, 8)}`;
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

module.exports = { generateBatchImagesController, generateImageDescriptions };
