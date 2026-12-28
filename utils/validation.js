// utils/validation.js
// Centralized input validation schemas using Zod

const { z } = require('zod');

// Schema for getNicheData and suggestCategory controllers
const getNicheDataSchema = z.object({
  niche: z.string().min(1).optional(),
  query: z.string().min(1).optional()
}).refine(data => data.niche || data.query, {
  message: 'Missing or invalid niche parameter',
});

module.exports = {
  getNicheDataSchema
};
