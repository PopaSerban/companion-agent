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
   - top_3_books: an array of the top 3 books in the niche, each as an object with properties: 
     - review_count (number)
     - score (number, required, must be a number between 0 and 5, or null if not available)
     - link (string, URL to the book)
     - price (number)
   - reasoning: a detailed explanation of why this is a good niche for a new publisher, referencing the data above
5. The format must be EXACTLY as specified. Do NOT return markdown, text, or any other format—only the JSON object.
6. In your reasoning, explicitly reference the review counts, scores, prices, and competition level, and explain why this niche is a good opportunity for a new publisher.
7. IMPORTANT: The 'score' field must be a number between 0 and 5, or null if not available. It cannot be undefined or missing.

Always use the tools provided. Do not make up data.
`;


async function suggestNicheAgent(userPreferences = {}) {
  console.log('[SuggestNicheAgent] Starting agent with userPreferences:', JSON.stringify(userPreferences));

  // 1. Get niche ideas
  console.log('[SuggestNicheAgent] Requesting niche ideas...');
  const nicheListRaw = await decideOnCategoriesTool.func();
  let niches;
  try {
    niches = JSON.parse(nicheListRaw);
    console.log('[SuggestNicheAgent] Received niches:', niches);
  } catch (e) {
    console.error('[SuggestNicheAgent] Failed to parse niche list:', nicheListRaw);
    throw new Error("Could not parse niche list: " + nicheListRaw);
  }
  if (!Array.isArray(niches) || niches.length === 0) {
    console.error('[SuggestNicheAgent] No niches generated. Output:', nicheListRaw);
    throw new Error("No niches generated. Output: " + JSON.stringify(nicheListRaw));
  }

  // 2. Get book data for each niche
  const nicheData = [];
  for (const niche of niches) {
    console.log(`[SuggestNicheAgent] Fetching book data for niche: "${niche}"`);
    let booksRaw;
    try {
      booksRaw = await getNicheDataTool.func(niche);
    } catch (e) {
      console.error(`[SuggestNicheAgent] Error fetching books for niche "${niche}":`, e);
      booksRaw = "[]";
    }
    let books;
    try {
      books = JSON.parse(booksRaw);
      console.log(`[SuggestNicheAgent] Books for "${niche}":`, books);
    } catch (e) {
      console.error(`[SuggestNicheAgent] Failed to parse books for niche "${niche}":`, booksRaw);
      books = [];
    }
    nicheData.push({ niche, books });
  }
  // Debug: log all aggregated data
  console.log('[SuggestNicheAgent] Aggregated nicheData:', JSON.stringify(nicheData, null, 2));

  // 3. Ask the LLM to analyze and pick the best, enforcing your schema
  // Use up-to-date LangChainJS parameter names and message-based prompt
  const llm = new ChatOpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    temperature: 0.7,
    model: process.env.OPENAI_MODEL || 'gpt-3.5-turbo'
  });

  // Message-based prompt for clarity and extensibility
  const analysisMessages = [
    {
      role: "system",
      content: SYSTEM_PROMPT
    },
    {
      role: "user",
      content: `Here are the candidate niches and their book data:\n${JSON.stringify(nicheData)}\n\nReturn ONLY a valid JSON object with the following structure:\n{\n  niche: string,\n  top_3_books: [{\n    review_count: number,\n    score: number (0-5) or null if not available,\n    link: string (URL),\n    price: number\n  }],\n  reasoning: string\n}\n\nIMPORTANT: The 'score' field must be a number between 0 and 5, or null. It cannot be undefined or missing.`
    }
  ];

  console.log('[SuggestNicheAgent] Sending analysis prompt to LLM...');
  const response = await llm.invoke(analysisMessages);
  const responseText = response.content || response.text || response;
  console.log('[SuggestNicheAgent] LLM raw response:', responseText);
  let parsed;
  try {
    parsed = NicheAnalysisSchema.parse(JSON.parse(responseText));
    console.log('[SuggestNicheAgent] Parsed structured analysis:', parsed);
  } catch (err) {
    console.error('[SuggestNicheAgent] LLM did not return valid structured output:', err.message, '\nOutput:', responseText);
    throw new Error("LLM did not return valid structured output: " + err.message + "\nOutput: " + responseText);
  }
  return parsed;
}


module.exports = { suggestNicheAgent };
