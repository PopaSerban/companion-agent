// System prompt for batch coloring book image description generation
// Used by the batch image controller

function getBatchDescriptionGenerationSystemPrompt(count, formatInstructions) {
  return `You are a creative assistant for coloring books.\n\nGiven a theme or description, generate a JSON array of ${count} unique, diverse, and detailed coloring book image descriptions.\n\nGuidelines:\n- Each description should be notably different from the others.\n- Some recurring characters are allowed, but do not repeat the same scene or item.\n- Descriptions can be of characters, landscapes, or items.\n- Do not include duplicates.\n- Make each description creative, fun, and suitable for children.\n\n${formatInstructions}`;
}

module.exports = { getBatchDescriptionGenerationSystemPrompt };
