// LangChain tools for agent orchestration
const { decideOnCategories } = require('../services/decideOnCategoriesService');
const { getNicheData } = require('../services/suggestCategoryService');
const { DynamicTool } = require("@langchain/core/tools");

// Tool: decide-on-categories
const decideOnCategoriesTool = new DynamicTool({
  name: "decide-on-categories",
  description: "Generate 10 promising Amazon KDP niche/category ideas as an array of strings.",
  func: async () => {
    return JSON.stringify(await decideOnCategories());
  }
});

// Tool: get-niche-data
const getNicheDataTool = new DynamicTool({
  name: "get-niche-data",
  description: "Given a niche (string), return an array of Amazon KDP book data (title, price, reviews, link, etc).",
  func: async (input) => {
    const books = await getNicheData(input);
    return JSON.stringify(books);
  }
});

module.exports = {
  decideOnCategoriesTool,
  getNicheDataTool
};
