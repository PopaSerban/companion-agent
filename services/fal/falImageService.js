const fal = require('@fal-ai/serverless-client');
const Bottleneck = require('bottleneck');

// Rate limiter for fal.ai API
const limiter = new Bottleneck({
  maxConcurrent: 10,
  minTime: 100  // 100ms between requests
});

// Configure fal.ai
fal.config({
  credentials: process.env.FAL_KEY
});

async function editImagesWithNanoBanana(input = {}) {
  const {
    prompt,
    imageUrls,
    resolution = '1K',
    outputFormat = 'jpeg',
    enableWebSearch = false,
  } = input;

  if (!prompt || typeof prompt !== 'string') {
    throw new Error('prompt is required and must be a string');
  }

  if (!Array.isArray(imageUrls) || imageUrls.length === 0) {
    throw new Error('imageUrls must be a non-empty array');
  }

  return limiter.schedule(async () => {
    try {
      const result = await fal.subscribe('fal-ai/nano-banana-pro/edit', {
        input: {
          prompt,
          image_urls: imageUrls,
          resolution,
          output_format: outputFormat,
          num_images: 1,
          enable_web_search: enableWebSearch,
        },
        logs: false,
        onQueueUpdate: (update) => {
          if (update.position !== undefined) {
            console.log(`[fal.ai nano-banana] Queue position: ${update.position}`);
          }
        },
      });

      if (!result.images || result.images.length === 0) {
        throw new Error('No image returned from fal.ai nano-banana-pro/edit');
      }

      const images = result.images.map((img) => ({
        url: img.url,
        contentType: img.content_type || 'image/png',
        fileName: img.file_name || null,
        width: img.width || null,
        height: img.height || null,
        fileSize: img.file_size || null,
      }));

      return {
        images,
        description: result.description || null,
        requestId: result.requestId || result.request_id || null,
      };
    } catch (error) {
      console.error('[fal.ai nano-banana] Edit error:', error);
      throw new Error(`fal.ai nano-banana edit failed: ${error.message}`);
    }
  });
}

module.exports = { editImagesWithNanoBanana };
