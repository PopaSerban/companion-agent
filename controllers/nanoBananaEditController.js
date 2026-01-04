// Controller for fal.ai nano-banana-pro/edit image editing

const axios = require('axios');
const { nanoBananaEditSchema } = require('../utils/validation');
const { editImagesWithNanoBanana } = require('../services/fal/falImageService');
const { ensureFolderPath, getUserRootFolderName } = require('../services/imagekit/folderService');
const { saveAndUploadImage } = require('../services/imagekit/batchImageUploadService');
const { spendCredits, checkCredits, InsufficientCreditsError } = require('../services/supabase/creditsService');
const { incrementUserGenerations } = require('../services/supabase/usersService');

const USE_IMAGEKIT = process.env.USE_IMAGEKIT === 'true' || false;

async function nanoBananaEditController(req, res) {
  const requestId = req.id || `nano-${Math.random().toString(36).slice(2, 11)}`;

  try {
    const userId = req.user && req.user.id ? req.user.id : null;
    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized' });
    }

    const parseResult = nanoBananaEditSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        error: 'Validation failed',
        details: parseResult.error.format(),
        requestId
      });
    }

    const {
      prompt,
      resolution,
      outputFormat,
      enableWebSearch
    } = parseResult.data;

    const files = Array.isArray(req.files) ? req.files : [];
    let imageUrls = [];

    if (files.length > 0) {
      imageUrls = files.map((file) => {
        const base64 = file.buffer.toString('base64');
        return `data:${file.mimetype};base64,${base64}`;
      });
    } else if (req.body.imageUrls) {
      if (Array.isArray(req.body.imageUrls)) {
        imageUrls = req.body.imageUrls;
      } else if (typeof req.body.imageUrls === 'string') {
        imageUrls = [req.body.imageUrls];
      }
    }

    if (!imageUrls.length) {
      return res.status(400).json({
        error: 'Validation failed',
        message: 'You must provide at least one image file (images[]) or imageUrls value',
        requestId
      });
    }

    if (imageUrls.length > 8) {
      return res.status(400).json({
        error: 'Validation failed',
        message: 'You can provide up to 8 images',
        requestId
      });
    }

    // Credits: 3 for 1K/2K, 5 for 4K
    const creditsToSpend = resolution === '4K' ? 5 : 3;

    // 1. Check credits first
    try {
      await checkCredits({ userId, amount: creditsToSpend });
    } catch (err) {
      if (err instanceof InsufficientCreditsError) {
        return res.status(402).json({ error: 'Insufficient credits' });
      }
      throw err;
    }

    // 2. Perform edit
    const editResult = await editImagesWithNanoBanana({
      prompt,
      imageUrls,
      resolution,
      outputFormat,
      enableWebSearch
    });

    // 3. Deduct credits and increment generations on success
    try {
      await spendCredits({ userId, amount: creditsToSpend, reason: 'image_generation' });
      await incrementUserGenerations(userId, 1);
    } catch (deductErr) {
      console.error(`[${requestId}] Failed to deduct credits or increment generations:`, deductErr.message);
    }

    const images = Array.isArray(editResult.images) ? editResult.images : [];

    let imageKitUploads = null;

    if (USE_IMAGEKIT && images.length > 0) {
      try {
        const userRoot = getUserRootFolderName({ id: userId });
        // nano-banana-edit doesn't seem to take a 'folder' in the schema, 
        // so it defaults to root '/u_<id>' or a fixed 'edited-photos' folder.
        // If we want it to follow the same logic (default to root if no folder),
        // we use userRoot directly.
        const segments = [userRoot]; 
        const imageKitFolder = await ensureFolderPath(segments);

        imageKitUploads = [];

        for (let i = 0; i < images.length; i++) {
          const img = images[i];
          if (!img || !img.url) continue;

          const response = await axios.get(img.url, { responseType: 'arraybuffer' });
          const buffer = Buffer.from(response.data);

          let ext = 'png';
          if (img.contentType === 'image/jpeg' || img.contentType === 'image/jpg') ext = 'jpg';
          if (img.contentType === 'image/webp') ext = 'webp';

          const baseName = img.fileName && typeof img.fileName === 'string'
            ? img.fileName.replace(/\.[^/.]+$/, '')
            : `edited_${i + 1}`;

          const fileName = `${baseName}.${ext}`;

          const uploadRes = await saveAndUploadImage(buffer, imageKitFolder, fileName, ['edited']);

          imageKitUploads.push({
            url: uploadRes.url,
            thumbnailUrl: uploadRes.thumbnailUrl,
            fileId: uploadRes.fileId,
            fileName: fileName
          });
        }
      } catch (uploadErr) {
        console.warn(`[${requestId}] ImageKit upload for edited-photos failed:`, uploadErr.message);
      }
    }

    res.json({
      requestId,
      userId,
      options: {
        prompt,
        resolution,
        outputFormat,
        enableWebSearch,
        imageCount: images.length
      },
      images,
      imageKit: USE_IMAGEKIT ? imageKitUploads : null,
      description: editResult.description,
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    const errorId = `err-${Math.random().toString(36).slice(2, 8)}`;
    console.error(`[${requestId}] [${errorId}] nano-banana edit failed:`, error);

    const errorResponse = {
      error: 'Image edit failed',
      message: error.message,
      errorId,
      requestId,
      timestamp: new Date().toISOString(),
      ...(process.env.NODE_ENV === 'development' && {
        stack: error.stack
      })
    };

    res.status(500).json(errorResponse);
  }
}

module.exports = { nanoBananaEditController };
