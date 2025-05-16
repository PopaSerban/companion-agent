// Service to generate word search puzzles with simple, direct approach
const { OpenAI } = require('openai');
const { ChatOpenAI } = require('@langchain/openai');
const { z } = require('zod');
const { getWordSearchPrompt } = require('../utils/wordSearchPrompt');
const { OPENAI_API_KEY } = require('../config');
const { filterDictionaryWords } = require('../utils/dictionaryFilter');

// Use GPT-4-0613 as default for word search generation
const OPENAI_MODEL = 'gpt-4-0613';

// Strict schema validation for word search words
// - Ensures words are only letters (a-z), no numbers, spaces, hyphens, or special chars
// - Length between 1-20 characters
const WordSchema = z.string()
  .min(1, "Word must have at least 1 character")
  .max(20, "Word must not exceed 20 characters")
  .regex(/^[a-zA-Z]+$/, "Word must contain only letters (a-z) with no spaces, numbers, or special characters");

/**
 * Compute cosine similarity between two embedding vectors
 * Used for semantic deduplication
 */
function cosineSimilarity(a, b) {
  let dot = 0, normA = 0, normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Get embeddings for a batch of words
 * @param {string[]} words - Array of words to embed
 * @param {OpenAI} client - OpenAI client instance
 * @returns {Promise<Array>} - Array of embeddings
 */
async function getEmbeddings(words, client) {
  try {
    const response = await client.embeddings.create({
      model: 'text-embedding-ada-002',
      input: words
    });
    return response.data.map(item => item.embedding);
  } catch (error) {
    console.error('[WordSearch] Embedding API Error:', error.message);
    return null;
  }
}

/**
 * Generate word search puzzles with simple direct approach
 * @param {string} description - Theme description for the word search
 * @param {number} puzzles - Number of puzzles to generate
 * @param {number} wordsPerPuzzle - Words per puzzle
 * @returns {Object} - Generated words and puzzles
 */
async function generateWordSearchPuzzles(description, puzzles = 50, wordsPerPuzzle = 20) {
  console.log(`[WordSearch] Starting request: description="${description}", puzzles=${puzzles}, wordsPerPuzzle=${wordsPerPuzzle}`);

  // Initialize clients and constants
  const llm = new ChatOpenAI({
    openAIApiKey: OPENAI_API_KEY,
    modelName: OPENAI_MODEL,
    temperature: 1.0 // High temperature for creativity and uniqueness
  });
  const openai = new OpenAI({ apiKey: OPENAI_API_KEY });

  const desiredCount = puzzles * wordsPerPuzzle;
  const targetWordCount = Math.min(desiredCount * 1.5, desiredCount + 500); // Increased buffer (1.5x) for deduplication
  const uniqueWords = new Set(); // Track words for string-based deduplication

  // PHASE 1: Collect raw words with simple, direct approach
  let attempts = 0;
  const maxAttempts = 14; // Increased as requested
  const batchSize = 300; // Increased batch size for better throughput
  
  console.log(`[WordSearch] Phase 1: Collecting ~${targetWordCount} unique raw words (max ${maxAttempts} attempts)...`);
  
  while (uniqueWords.size < targetWordCount && attempts < maxAttempts) {
    attempts++;
    
    // Get system prompt from the utility
    const systemPrompt = getWordSearchPrompt(description, puzzles, wordsPerPuzzle);
    
    // Stronger, explicit prompt to forbid invented words
    let userPrompt = `Generate ${batchSize} single-word terms related to: "${description}"

RULES:
- Each word must contain ONLY letters a-z (no spaces, hyphens, numbers, or special characters)
- Each word must be 3-20 characters long
- Words must be relevant to the theme
- DO NOT combine words (e.g. no "sexytalk" - keep "sexy" and "talk" separate)
- Each word should be a distinct concept
- DO NOT invent or make up any words. If you are unsure if a word is real, SKIP IT.
- VERY IMPORTANT: Format your response as a JSON array like this EXACTLY: ["word1", "word2", "word3", ...]
- INCLUDE AT LEAST 200 WORDS in your response
- DO NOT include any explanations, markdown formatting, or text outside the JSON array`;
    
    // Include list of words to avoid in subsequent calls
    if (uniqueWords.size > 0) {
      const recentWords = Array.from(uniqueWords).slice(-100).join(', ');
      userPrompt += `\n\nDO NOT include any of these words you've already generated: [${recentWords}]`;
    }
    
    userPrompt += `\n\nFormat your response as a valid JSON array only: ["word1", "word2", ...]. No other text.`;
    
    console.log(`[WordSearch] LLM call #${attempts} requesting ${batchSize} words...`);
    
    let candidates = [];
    try {
      // Direct approach asking for JSON array
      const response = await llm.call([
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt }
      ]);
      
      // Process response content
      const content = response.content.trim();
      console.log(`[WordSearch] Response length: ${content.length} characters`);
      
      // Try multiple methods to extract JSON array
      let extractedArray = [];
      let extractionMethod = 'none';
      
      // Method 1: Direct JSON parsing if the entire response is a JSON array
      try {
        // Clean up the content by finding the first [ and the last ]
        const startIdx = content.indexOf('[');
        const endIdx = content.lastIndexOf(']');
        
        if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
          const jsonContent = content.substring(startIdx, endIdx + 1);
          extractedArray = JSON.parse(jsonContent);
          extractionMethod = 'direct-json';
        } else {
          throw new Error('No JSON array markers found');
        }
      } catch (parseError) {
        console.log(`[WordSearch] Direct JSON parse failed: ${parseError.message}`);
        
        // Method 2: Find all quoted words using regex
        const quotedWords = content.match(/"([a-zA-Z]{1,20})"/g);
        if (quotedWords && quotedWords.length > 0) {
          extractedArray = quotedWords.map(w => w.replace(/"/g, ''));
          extractionMethod = 'quoted-strings';
        } else {
          // Method 3: Last resort - extract anything that looks like words
          const wordMatches = content.match(/[a-zA-Z]{3,20}/g); // Only words with at least 3 chars
          if (wordMatches && wordMatches.length > 0) {
            // Filter out common English words that might appear in explanatory text
            const commonWords = ['the', 'and', 'for', 'that', 'with', 'this', 'here', 'are', 'words', 'array', 'json'];
            extractedArray = wordMatches
              .filter(w => !commonWords.includes(w.toLowerCase()))
              .filter(w => w.length >= 3 && /^[a-zA-Z]+$/.test(w));
            extractionMethod = 'raw-text-extraction';
          }
        }
      }
    
      // Log extraction results
      console.log(`[WordSearch] Extracted ${extractedArray.length} candidate words via ${extractionMethod}`);
      candidates = extractedArray;
    } catch (error) {
      console.error(`[WordSearch] Error in LLM call #${attempts}:`, error.message);
      continue; // Skip to next attempt
    }
    
    // Validate and add unique words
    let addedCount = 0;
    
    // Track root words in this batch to avoid variations like "fuck" and "kinkyfuck"
    const commonRootWords = ['fuck', 'sex', 'dick', 'cock', 'pussy', 'cum', 'ass', 'tit'];
    let rejectedCount = 0;
    
    for (const word of candidates) {
      // Only process if it looks like a word
      if (typeof word === 'string') {
        try {
          // Simple normalization and validation
          const normalizedWord = word.trim().toLowerCase();
          
          // Skip empty strings or very short words
          if (normalizedWord.length < 2) continue;
          
          // Check if this is a variation of common root words (e.g., kinkyfuck, sexdoll, etc.)
          let hasCommonRoot = false;
          for (const rootWord of commonRootWords) {
            // Check if this word contains a root word as a substring
            if (normalizedWord !== rootWord && normalizedWord.includes(rootWord)) {
              hasCommonRoot = true;
              rejectedCount++;
              break;
            }
          }
          if (hasCommonRoot) continue;
          
          // Validate with regex directly for speed
          if (/^[a-z]{1,20}$/.test(normalizedWord) && !uniqueWords.has(normalizedWord)) {
            uniqueWords.add(normalizedWord);
            addedCount++;
          }
        } catch (e) {
          // Skip problematic entries
        }
      }
    }
    
    console.log(`[WordSearch] Rejected ${rejectedCount} words with common roots`);
    
    console.log(`[WordSearch] Added ${addedCount} new valid words. Total unique: ${uniqueWords.size}/${targetWordCount}`);
    
    // If we're making very little progress, try a different approach
    if (addedCount < 20 && attempts < maxAttempts) {
      console.log(`[WordSearch] Low yield detected. Trying alternative prompt in next call...`);
      // For next attempt, try a more forceful prompt if we're not getting enough words
      if (attempts % 3 === 0) {
        // Every third attempt with low yield, increase temperature temporarily
        llm.temperature = Math.min(llm.temperature + 0.1, 1.3);
        console.log(`[WordSearch] Increased temperature to ${llm.temperature} to encourage variety`);
      }
    }
  }
  
  // PHASE 2: Dictionary filtering before semantic deduplication
  const candidateWords = Array.from(uniqueWords);
  console.log(`[WordSearch] Phase 2: Dictionary filtering of ${candidateWords.length} words...`);
  const dictionaryFiltered = await filterDictionaryWords(candidateWords);
  const filteredOut = candidateWords.length - dictionaryFiltered.length;
  if (filteredOut > 0) {
    console.warn(`[WordSearch] Filtered out ${filteredOut} non-dictionary words before deduplication.`);
  }
  if (dictionaryFiltered.length < desiredCount * 0.8) {
    const warning = `Too few valid words after filtering (${dictionaryFiltered.length}/${desiredCount}). Only returning valid words.`;
    return {
      words: dictionaryFiltered.slice(0, Math.min(dictionaryFiltered.length, desiredCount)),
      warning
    };
  }
  // Skip semantic deduplication if we barely have enough words
  if (dictionaryFiltered.length <= desiredCount * 1.05) {
    console.log(`[WordSearch] Skipping semantic deduplication - word count (${dictionaryFiltered.length}) too close to target (${desiredCount})`);
    // Always truncate to exactly the desired count
    const finalWords = dictionaryFiltered.slice(0, Math.min(dictionaryFiltered.length, desiredCount));
    let warning = undefined;
    if (filteredOut > 0) {
      warning = `Filtered out ${filteredOut} non-dictionary words. Returned only valid words.`;
    }
    if (finalWords.length < desiredCount) {
      warning = (warning ? warning + ' ' : '') + `Only generated ${finalWords.length} of ${desiredCount} requested words after filtering.`;
    }
    return {
      words: finalWords,
      warning
    };
  }
  // Use filtered words for semantic deduplication
  const candidateWordsFiltered = dictionaryFiltered;
  
  // Get embeddings for semantic comparison
  const embeddings = await getEmbeddings(candidateWords, openai);
  if (!embeddings) {
    console.warn(`[WordSearch] Embedding generation failed. Falling back to simple deduplication.`);
    const finalWords = candidateWords.slice(0, Math.min(candidateWords.length, desiredCount));
    
    return {
      words: finalWords,
      warning: "Embedding failed, semantic deduplication skipped"
    };
  }
  
  // Perform semantic deduplication with similarity threshold
  const semanticUniqueWords = [];
  const semanticUniqueEmbeddings = [];
  const similarityThreshold = 0.92; // Adjust threshold as needed
  
  for (let i = 0; i < candidateWords.length && semanticUniqueWords.length < desiredCount; i++) {
    const candidateEmbedding = embeddings[i];
    
    // Check if this word is semantically similar to any already selected word
    let isDuplicate = false;
    for (let j = 0; j < semanticUniqueEmbeddings.length; j++) {
      const similarity = cosineSimilarity(candidateEmbedding, semanticUniqueEmbeddings[j]);
      if (similarity > similarityThreshold) {
        isDuplicate = true;
        break;
      }
    }
    
    // Add word if it's semantically unique
    if (!isDuplicate) {
      semanticUniqueWords.push(candidateWords[i]);
      semanticUniqueEmbeddings.push(candidateEmbedding);
    }
  }
  
  // Finalize results - always truncate to exactly desiredCount 
  const finalWords = semanticUniqueWords.slice(0, Math.min(semanticUniqueWords.length, desiredCount));
  console.log(`[WordSearch] Finished. Returning ${finalWords.length} semantically unique words (truncated to ${desiredCount} max).`);
  
  // Add warning if we couldn't generate enough words
  let warning = undefined;
  if (finalWords.length < desiredCount) {
    warning = `Only generated ${finalWords.length} of ${desiredCount} requested words after ${attempts} attempts`;
    console.warn(`[WordSearch] Warning: ${warning}`);
  }
  
  return {
    words: finalWords,
    warning
  };
}

module.exports = { generateWordSearchPuzzles };
