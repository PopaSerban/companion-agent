// Core dependencies
const fs = require('fs/promises');
const path = require('path');
const axios = require('axios');

// Services - REUSE EXISTING
const { generateImageDescriptions } = require('./generateBatchImagesController');
const { upscaleForKDP } = require('../utils/imageProcessing');
const { kbiBatchSchema } = require('../utils/validation');
const batchImageUploadService = require('../services/imagekit/batchImageUploadService');
const PATHS = require('../config/paths');
const { ensureFolderPath, getUserRootFolderName } = require('../services/imagekit/folderService');
const { upsertGenerationByUserAndFolder } = require('../services/supabase/generationsService');
const { spendCredits, checkCredits, InsufficientCreditsError } = require('../services/supabase/creditsService');
const { incrementUserGenerations } = require('../services/supabase/usersService');

// Services - NEW
const { FalQueueManager } = require('../services/fal/falQueueManager');
const { generateFalImage } = require('../services/fal/falImageService');
const { SSEManager } = require('../services/streaming/sseManager');

// Constants - MATCH EXISTING
const MAX_CONCURRENT_GENERATIONS = 10; // Upgraded from 4
const MAX_RETRY_ATTEMPTS = 2;
const DEFAULT_IMAGE_COUNT = 60;
const USE_IMAGEKIT = process.env.USE_IMAGEKIT === 'true' || false;
const SAVE_LOCALLY = process.env.SAVE_LOCALLY !== 'false';

/**
 * Controller for /api/kbi-batch-generator
 * IDENTICAL API contract to /api/generate-batch-images
 * Enhanced with fal.ai, dynamic queue, and optional SSE streaming
 */
async function kbiBatchGeneratorController(req, res, next) {
  const startTime = Date.now();
  let requestId = req.id || `kbi-${Math.random().toString(36).slice(2, 11)}`;
  let userId = null;
  let sse = null;
  const isStreaming = req.headers.accept?.includes('text/event-stream');

  try {
    // Auth middleware attaches req.user; require authenticated user
    if (req.user && req.user.id) {
      userId = req.user.id;
    }
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    // Input validation - IDENTICAL to existing endpoint
    const parseResult = kbiBatchSchema.safeParse(req.body);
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

    // Initialize SSE if client accepts streaming
    if (isStreaming) {
      sse = new SSEManager(res);
      sse.send('init', {
        requestId,
        total: imageCount,
        status: 'started',
        timestamp: new Date().toISOString()
      });
    }

    // Log request - IDENTICAL
    console.log(`[${requestId}] Starting KBI batch generation`, {
      description: description.substring(0, 50) + (description.length > 50 ? '...' : ''),
      folder,
      imageCount,
      categoryId,
      streaming: isStreaming,
      timestamp: new Date().toISOString()
    });

    // Create output directory - IDENTICAL pattern (different subfolder)
    const { folderName, folderPath } = await getNormalizedFolderPath(folder);
    await fs.mkdir(folderPath, { recursive: true });

    // Create ImageKit per-user folder - IDENTICAL pattern
    let imageKitFolder = null;
    let logicalFolderPath = folderName;
    if (USE_IMAGEKIT && userId) {
      logicalFolderPath = folderName;
      const userRoot = getUserRootFolderName({ id: userId });
      const absolutePath = await ensureFolderPath([userRoot, folderName]);
      imageKitFolder = absolutePath;
      console.log(`Ensured ImageKit folder: ${absolutePath} (logical: ${logicalFolderPath})`);
    } else if (USE_IMAGEKIT && !userId) {
      console.warn('ImageKit upload requested but user is unauthenticated; skipping ImageKit upload.');
    }

    // Generate descriptions - REUSE EXISTING FUNCTION
    const descriptions = await generateImageDescriptions(description, imageCount, categoryId);
    console.log(`[${requestId}] Generated ${descriptions.length} descriptions`);

    if (sse) {
      sse.send('descriptions_ready', { count: descriptions.length });
    }

    // Process images with dynamic queue - NEW ARCHITECTURE
    const results = await processImageBatchWithFal(
      descriptions,
      folderPath,
      categoryId,
      imageKitFolder,
      requestId,
      sse
    );

    // Calculate success/failure stats - IDENTICAL
    const successful = results.filter(r => !r.error).length;
    const failed = results.length - successful;
    const duration = ((Date.now() - startTime) / 1000).toFixed(2);

    // 3. Deduct credits and increment generations on success
    try {
      if (successful > 0) {
        await spendCredits({ userId, amount: successful, reason: 'image_generation' });
        await incrementUserGenerations(userId, successful);
        console.log(`[${requestId}] Deducted ${successful} credits and incremented generations`);
      }
    } catch (deductErr) {
      console.error(`[${requestId}] Failed to deduct credits or increment generations:`, deductErr.message);
    }

    // Log completion - IDENTICAL
    console.log(`[${requestId}] KBI batch completed in ${duration}s`, {
      successful,
      failed,
      folder: folderName,
      duration: `${duration}s`
    });

    // Persist to database - IDENTICAL pattern
    try {
      const pairs = results
        .map((r, i) => ({ 
          url: r && r.imagekit && r.imagekit.upscaled && r.imagekit.upscaled.url, 
          desc: descriptions[i] 
        }))
        .filter(p => !!p.url);
      
      const imageUrls = pairs.map(p => p.url);
      const usedDescriptions = pairs.map(p => p.desc);
      
      const generationDoc = {
        userId,
        folderName,
        folderPath: (USE_IMAGEKIT && imageKitFolder) ? `kbi-batch/${folderName}` : folderName,
        descriptions: usedDescriptions,
        imageUrls,
        generationType: 'kbiBatch'  // Different type for tracking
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

    // Respond with results - IDENTICAL STRUCTURE
    const responseData = {
      requestId,
      folder: folderName,
      generated: successful,
      failed,
      total: results.length,
      duration: `${duration}s`,
      storage: {
        local: SAVE_LOCALLY ? { folderPath, folderName } : null,
        imageKit: USE_IMAGEKIT ? (imageKitFolder ? { 
          absolutePath: imageKitFolder, 
          logicalPath: `kbi-batch/${folderName}` 
        } : null) : null
      },
      images: results,
      timestamp: new Date().toISOString()
    };

    if (sse) {
      sse.send('complete', responseData);
      sse.close();
    } else {
      res.json(responseData);
    }

  } catch (error) {
    const errorId = `err-${Math.random().toString(36).slice(2, 8)}`;
    console.error(`[${requestId}] [${errorId}] KBI batch generation failed:`, error);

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

    if (sse) {
      sse.send('error', errorResponse);
      sse.close();
    } else {
      const statusCode = 500;
      res.status(statusCode).json(errorResponse);
    }
  }
}

/**
 * Process images with fal.ai using dynamic queue
 * NEW IMPLEMENTATION - replaces processImageBatch from existing controller
 */
async function processImageBatchWithFal(descriptions, folderPath, category, imageKitFolder, requestId, sse) {
  const queueManager = new FalQueueManager(MAX_CONCURRENT_GENERATIONS);
  const results = [];

  // Add all tasks to queue
  const tasks = descriptions.map((desc, i) =>
    queueManager.addTask(async () => {
      const index = i + 1;
      const imgId = `img-${index}`;

      try {
        if (sse) {
          sse.send('image_progress', {
            index,
            status: 'generating',
            description: desc.substring(0, 50) + '...'
          });
        }

        console.log(`[${requestId}] [${imgId}] Processing: "${desc.substring(0, 50)}..."`);

        // Generate image with fal.ai - NEW
        const falResult = await generateFalImage(desc, { category });

        // Download image from fal.ai URL
        const imageResponse = await axios.get(falResult.imageUrl, {
          responseType: 'arraybuffer'
        });
        const imageBuffer = Buffer.from(imageResponse.data);

        // Save base image locally
        const fileName = `image_${index}.png`;
        const baseFilePath = path.join(folderPath, fileName);
        await fs.writeFile(baseFilePath, imageBuffer);

        // Upscale for KDP - IDENTICAL to existing
        const upscaledBuffer = await upscaleForKDP(imageBuffer, {
          removeWhite: true,
          whiteThreshold: 160
        });

        const upscaledFileName = `upscaled_${fileName}`;
        const upscaledFilePath = path.join(folderPath, upscaledFileName);
        await fs.writeFile(upscaledFilePath, upscaledBuffer);

        // Initialize result - IDENTICAL structure
        const result = {
          desc,
          file: fileName,
          filePath: baseFilePath,
          upscaled: upscaledFileName,
          upscaledPath: upscaledFilePath,
          imagekit: null
        };

        // Upload to ImageKit - IDENTICAL to existing
        if (USE_IMAGEKIT && imageKitFolder) {
          const upscaledUploadResult = await batchImageUploadService.saveAndUploadImage(
            upscaledBuffer,
            imageKitFolder,
            upscaledFileName
          );

          result.imagekit = {
            upscaled: {
              url: upscaledUploadResult.url,
              thumbnailUrl: upscaledUploadResult.thumbnailUrl,
              fileId: upscaledUploadResult.fileId
            }
          };
        }

        console.log(`[${requestId}] [${imgId}] Generated locally: ${baseFilePath}`);
        console.log(`[${requestId}] [${imgId}] Upscaled locally: ${upscaledFilePath}`);

        if (result.imagekit && result.imagekit.upscaled) {
          console.log(`[${requestId}] [${imgId}] Uploaded to ImageKit: ${result.imagekit.upscaled.url}`);
        }

        if (sse) {
          sse.send('image_complete', {
            index,
            desc: result.desc,
            file: result.upscaled,
            imagekit: result.imagekit
          });
          sse.send('batch_progress', queueManager.getMetrics());
        }

        return result;

      } catch (error) {
        console.error(`[${requestId}] [${imgId}] Error:`, error.message);
        
        if (sse) {
          sse.send('image_error', {
            index,
            error: error.message
          });
        }

        return {
          desc,
          error: error.message,
          stack: process.env.NODE_ENV === 'development' ? error.stack : undefined,
          requestId: imgId
        };
      }
    }, { index: i, description: desc })
  );

  // Wait for all tasks to complete
  const taskResults = await Promise.all(tasks);

  // Extract results from task wrappers
  taskResults.forEach(taskResult => {
    if (taskResult.success) {
      results.push(taskResult.result);
    } else {
      results.push({
        desc: taskResult.metadata.description,
        error: taskResult.error.message
      });
    }
  });

  return results;
}

/**
 * Normalize folder name - IDENTICAL to existing
 */
async function getNormalizedFolderPath(folder) {
  const folderName = folder
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .toLowerCase();

  const folderPath = path.join(PATHS.IMAGES, 'kbi-batch', folderName);

  try {
    await fs.mkdir(path.dirname(folderPath), { recursive: true });
  } catch (error) {
    console.error('Error creating directory:', error);
    throw error;
  }

  return { folderName, folderPath };
}

module.exports = { kbiBatchGeneratorController };
