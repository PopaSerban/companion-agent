// Zod schema for validating array of arrays of strings (puzzles)
const { z } = require('zod');

// Each puzzle is an array of strings (words/phrases)
const WordSearchWordsSchema = z.array(
  z.array(
    z.string().min(1).max(20)
  ).min(1)
);

module.exports = { WordSearchWordsSchema };
