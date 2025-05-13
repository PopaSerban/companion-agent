// Agent orchestrator for KDP cover generation
const { generateKdpCover } = require('../services/generateKdpCoverService');
const z = require('zod');

const KdpCoverInputSchema = z.object({
  description: z.string().min(10),
  niche: z.string().min(2)
});

async function generateKdpCoverAgent(input) {
  const parse = KdpCoverInputSchema.safeParse(input);
  if (!parse.success) {
    throw new Error('Invalid input: ' + JSON.stringify(parse.error.issues));
  }
  return await generateKdpCover(parse.data.description, parse.data.niche);
}

module.exports = { generateKdpCoverAgent };
