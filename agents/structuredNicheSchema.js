// Zod schema for enforcing structured output from LangChain agent
const { z } = require('zod');

const BookSchema = z.object({
  review_count: z.number(),
  score: z.number().nullable().optional(),
  link: z.string().url(),
  price: z.number()
});

const NicheAnalysisSchema = z.object({
  niche: z.string(),
  top_3_books: z.array(BookSchema).length(3),
  reasoning: z.string()
});

module.exports = { NicheAnalysisSchema };
