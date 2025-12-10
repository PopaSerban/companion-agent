const fal = require('@fal-ai/serverless-client');
const Bottleneck = require('bottleneck');
const { getColoringBookPreprompt } = require('../../utils/coloringBookPreprompt');

// Rate limiter for fal.ai API
const limiter = new Bottleneck({
  maxConcurrent: 10,
  minTime: 100  // 100ms between requests
});

// Configure fal.ai
fal.config({
  credentials: process.env.FAL_KEY
});

/**
 * Generate coloring book image using fal.ai
 * @param {string} prompt - Image description
 * @param {object} options - Generation options
 * @returns {Promise<{imageUrl: string, seed: number}>}
 */
async function generateFalImage(prompt, options = {}) {
  const {
    model = process.env.FAL_MODEL || 'fal-ai/flux-pro',
    category = 0
  } = options;

  // Use SAME preprompts as existing endpoint
  const preprompt = getColoringBookPreprompt(category);
  const fullPrompt = `${preprompt}\n\n${prompt}`;

  return limiter.schedule(async () => {
    try {
      const result = await fal.subscribe(model, {
        input: {
          prompt: fullPrompt,
          image_size: {
            width: 1024,
            height: 1536
          },
          num_inference_steps: 28,
          guidance_scale: 3.5,
          num_images: 1,
          enable_safety_checker: true
        },
        logs: false,
        onQueueUpdate: (update) => {
          if (update.position !== undefined) {
            console.log(`[fal.ai] Queue position: ${update.position}`);
          }
        }
      });

      if (!result.images || result.images.length === 0) {
        throw new Error('No image returned from fal.ai');
      }

      return {
        imageUrl: result.images[0].url,
        seed: result.seed || null,
        contentType: result.images[0].content_type || 'image/png'
      };
    } catch (error) {
      console.error('[fal.ai] Generation error:', error);
      throw new Error(`fal.ai generation failed: ${error.message}`);
    }
  });
}

module.exports = { generateFalImage };
