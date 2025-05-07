// Zod schema for enforcing an array of strings (coloring book image descriptions)
const { z } = require('zod');

const ImageDescriptionsSchema = z.array(z.string().min(5).max(300)).min(1);

module.exports = { ImageDescriptionsSchema };
