// LangChain agent that orchestrates KDP niche suggestion and analysis
const { decideOnCategoriesTool, getNicheDataTool } = require('./langchainTools');
const { ChatOpenAI } = require('@langchain/openai');
const { NicheAnalysisSchema } = require('./structuredNicheSchema');
const { initializeAgentExecutorWithOptions } = require('langchain/agents');

const tools = [decideOnCategoriesTool, getNicheDataTool];

const SYSTEM_PROMPT = `
You are a KDP Niche Analysis Agent. Your job is to:
1. Use the "decide-on-categories" tool to generate 10 promising Amazon KDP niches.
2. For each niche, use the "get-niche-data" tool to gather book data from Amazon.
3. Analyze the results and recommend ONLY ONE best niche for a new KDP publisher.
4. Your response MUST be a valid JSON object with the following properties:
   - niche: the chosen niche name (string)
   - top_3_books: an array of the top 3 books in the niche, each as an object with properties: review_count (number), score (number), link (string), and price (number)
   - reasoning: a detailed explanation of why this is a good niche for a new publisher, referencing the data above
5. The format must be EXACTLY as specified. Do NOT return markdown, text, or any other format—only the JSON object.
6. In your reasoning, explicitly reference the review counts, scores, prices, and competition level, and explain why this niche is a good opportunity for a new publisher.
Always use the tools provided. Do not make up data.
`;


async function suggestNicheAgent(userPreferences = {}) {
  // 1. Get niche ideas
  const nicheListRaw = await decideOnCategoriesTool.func();
  let niches;
  try {
    niches = JSON.parse(nicheListRaw);
  } catch (e) {
    throw new Error("Could not parse niche list: " + nicheListRaw);
  }
  if (!Array.isArray(niches) || niches.length === 0) {
    throw new Error("No niches generated. Output: " + JSON.stringify(nicheListRaw));
  }

  // 2. Get book data for each niche
  const nicheData = [];
  for (const niche of niches) {
    let booksRaw;
    try {
      booksRaw = await getNicheDataTool.func(niche);
    } catch (e) {
      booksRaw = "[]";
    }
    let books;
    try {
      books = JSON.parse(booksRaw);
    } catch (e) {
      books = [];
    }
    nicheData.push({ niche, books });
  }
  // Debug: log all aggregated data
  console.log('Aggregated nicheData:', JSON.stringify(nicheData, null, 2));

  // 3. Ask the LLM to analyze and pick the best, enforcing your schema
  const llm = new ChatOpenAI({
    openAIApiKey: process.env.OPENAI_API_KEY,
    temperature: 0.7,
    modelName: process.env.OPENAI_MODEL || 'gpt-3.5-turbo'
  });

  const analysisPrompt = `
${SYSTEM_PROMPT}
Here are the candidate niches and their book data:
${JSON.stringify(nicheData)}

Return ONLY a valid JSON object matching this schema: { niche: string, top_3_books: [{review_count, score, link, price}], reasoning: string }
`;

  const response = await llm.invoke(analysisPrompt);
  const responseText = response.content || response.text || response;
  let parsed;
  try {
    parsed = NicheAnalysisSchema.parse(JSON.parse(responseText));
  } catch (err) {
    throw new Error("LLM did not return valid structured output: " + err.message + "\nOutput: " + responseText);
  }
  return parsed;
}


module.exports = { suggestNicheAgent };
