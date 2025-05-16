// Utility to filter words against an English dictionary using the 'word-list' npm package
const fs = require('fs');
let validWords = null;

// Dynamically import the path to the word-list file (ESM module)
async function loadWordList() {
  if (validWords) return validWords;
  const wordListModule = await import('word-list');
  const wordListPath = wordListModule.default;
  validWords = new Set(
    fs.readFileSync(wordListPath, 'utf8')
      .split('\n')
      .map(w => w.trim().toLowerCase())
      .filter(Boolean)
  );
  return validWords;
}

/**
 * Filters an array of words, returning only those present in the dictionary.
 * @param {string[]} words - Array of candidate words
 * @returns {Promise<string[]>} - Array of valid dictionary words
 */
async function filterDictionaryWords(words) {
  const dict = await loadWordList();
  return words.filter(word => dict.has(word.toLowerCase()));
}

module.exports = { filterDictionaryWords };

