// Agent orchestrator for KDP cover generation
const { generateKdpCover } = require('../services/kdp/generateKdpCoverService');
const z = require('zod');

const KdpCoverInputSchema = z.object({
  title: z.string().optional(),
  description: z.string().optional(),
  author: z.string().optional(),
  text: z.string().optional(),
  objects: z.array(z.string()).optional(),
  niche: z.string().min(2)
});

async function generateKdpCoverAgent(input) {
  const parse = KdpCoverInputSchema.safeParse(input);
  if (!parse.success) {
    throw new Error('Invalid input: ' + JSON.stringify(parse.error.issues));
  }
  // Pass all fields to generateKdpCover
  return await generateKdpCover(parse.data);
}

module.exports = { generateKdpCoverAgent };
