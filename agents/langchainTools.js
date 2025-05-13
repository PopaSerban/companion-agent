// LangChain tools for agent orchestration
const { decideOnCategories } = require('../services/decideOnCategoriesService');
const { getNicheData } = require('../services/suggestCategoryService');
const { DynamicTool } = require("@langchain/core/tools");

// Tool: decide-on-categories
const decideOnCategoriesTool = new DynamicTool({
  name: "decide-on-categories",
  description: "Generate 10 promising Amazon KDP niche/category ideas as an array of strings.",
  func: async () => {
    try {
      return JSON.stringify(await decideOnCategories());
    } catch (error) {
      return JSON.stringify({ error: error.message || "Failed to generate categories." });
    }
  }
});

// Tool: get-niche-data
const getNicheDataTool = new DynamicTool({
  name: "get-niche-data",
  description: "Given a niche (string), return an array of Amazon KDP book data (title, price, reviews, link, etc).",
  func: async (input) => {
    try {
      if (typeof input !== "string" || !input.trim()) {
        return JSON.stringify({ error: "Input must be a non-empty string niche." });
      }
      const books = await getNicheData(input);
      return JSON.stringify(books);
    } catch (error) {
      return JSON.stringify({ error: error.message || "Failed to fetch niche data." });
    }
  }
});

module.exports = {
  decideOnCategoriesTool,
  getNicheDataTool
};
