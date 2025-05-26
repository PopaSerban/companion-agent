const express = require('express');
const router = express.Router();
const { generateBatchImagesController } = require('../controllers/generateBatchImagesController');
const { promptInjectionProtection } = require('../middleware/promptProtection');

// Apply prompt injection protection to the batch image generation endpoint
router.post(
  '/generate-batch-images',
  // Enhanced middleware with hybrid detection
  promptInjectionProtection({
    enabled: process.env.NODE_ENV !== 'test',
    errorMessage: 'Your request could not be processed. Please modify your input and try again.',
    fieldsToCheck: ['description', 'prompt'],
    logAttempts: process.env.NODE_ENV !== 'test',
    enableAIVerification: process.env.ENABLE_AI_VERIFICATION !== 'false',
    aiVerificationThreshold: parseFloat(process.env.AI_VERIFICATION_THRESHOLD) || 0.7,
    aiModel: process.env.AI_VERIFICATION_MODEL || 'gpt-3.5-turbo',
    maxTextLength: parseInt(process.env.AI_MAX_TEXT_LENGTH) || 1000
  }),
  // The main controller
  generateBatchImagesController
);

module.exports = router;
