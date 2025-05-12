// Service to generate 10 Amazon KDP niche/category ideas using LangChain and OpenAI
const { ChatOpenAI } = require("@langchain/openai");
const { ChatPromptTemplate } = require("@langchain/core/prompts");

const prompt = ChatPromptTemplate.fromTemplate(
  `Suggest 10 promising, diverse, and specific Amazon KDP book niches or categories that someone could research for new book projects. List only the niche/category names as a numbered list.`
);

const { OPENAI_API_KEY, OPENAI_MODEL } = require('../config');

async function decideOnCategories() {
  const llm = new ChatOpenAI({
    openAIApiKey: OPENAI_API_KEY,
    temperature: 0.7,
    modelName: OPENAI_MODEL
  });

  const chain = prompt.pipe(llm);
  const result = await chain.invoke({});
  // result.content contains the LLM's response
  const ideas = result.content
    .split("\n")
    .map(line => line.replace(/^\d+\.?\s*/, "").trim())
    .filter(line => line.length > 0);
  return ideas;
}

module.exports = { decideOnCategories };
