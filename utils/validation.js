// utils/validation.js
// Centralized input validation schemas using Zod

const { z } = require('zod');

// Schema for A+ content generation
const aPlusContentSchema = z.object({
  productDescription: z.string().min(1, 'Product description is required'),
  niche: z.string().min(1, 'Target niche is required'),
  folderName: z.string().optional()
});

// Schema for batch image generation
const batchImagesSchema = z.object({
  description: z.string().min(1, 'Description is required'),
  folder: z.string().min(1, 'Folder is required'),
  count: z.number().int().min(1).max(100).optional(),
  category: z.number().int().refine((val) => [0, 1, 2].includes(val), {
    message: 'Category must be 0 (kids), 1 (mature kids), or 2 (adults).'
  })
});

// Schema for word search puzzle generation
const wordSearchSchema = z.object({
  description: z.string().min(1, 'Description is required'),
  puzzles: z.number().int().min(1).max(200).optional(),
  wordsPerPuzzle: z.number().int().min(1).max(50).optional(),
  nsfw: z.boolean().optional().default(false)
});

// Schema for getNicheData and suggestCategory controllers
const getNicheDataSchema = z.object({
  niche: z.string().min(1).optional(),
  query: z.string().min(1).optional()
}).refine(data => data.niche || data.query, {
  message: 'Missing or invalid niche parameter',
});

// Schema for generateBookImage controller
const generateBookImageSchema = z.object({
  prompt: z.string().min(1, 'Prompt is required.')
});

// Schema for KBI batch generation (identical to batchImagesSchema)
const kbiBatchSchema = z.object({
  description: z.string().min(1, 'Description is required'),
  folder: z.string().min(1, 'Folder is required'),
  count: z.number().int().min(1).max(100).optional(),
  category: z.number().int().refine((val) => [0, 1, 2].includes(val), {
    message: 'Category must be 0 (kids), 1 (mature kids), or 2 (adults).'
  })
});

const nanoBananaEditSchema = z.object({
  prompt: z.string().min(1, 'Prompt is required'),
  resolution: z.enum(['1K', '2K', '4K']).optional().default('1K'),
  outputFormat: z.enum(['jpeg', 'png', 'webp']).optional().default('jpeg'),
  enableWebSearch: z.coerce.boolean().optional().default(false)
});

module.exports = {
  aPlusContentSchema,
  batchImagesSchema,
  wordSearchSchema,
  getNicheDataSchema,
  generateBookImageSchema,
  kbiBatchSchema,
  nanoBananaEditSchema
};
