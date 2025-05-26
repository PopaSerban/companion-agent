// Service to generate word search puzzles with simple, direct approach
const { OpenAI } = require('openai');
const { ChatOpenAI } = require('@langchain/openai');
const { z } = require('zod');
const { getWordSearchPrompt } = require('../utils/wordSearchPrompt');
const { OPENAI_API_KEY } = require('../config');
const { filterDictionaryWords } = require('../utils/dictionaryFilter');
const LDNOOBW = require('../utils/ldnoobw');

// Use GPT-4-0613 as default for word search generation
const OPENAI_MODEL = 'gpt-3.5-turbo';
const OPENAI_MODEL_NSFW = 'gpt-4-0613';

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
async function generateWordSearchPuzzles(description, puzzles = 50, wordsPerPuzzle = 20, nsfw = false) {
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
  const maxAttempts = 18; // Increased as requested
  const batchSize = 300; // Increased batch size for better throughput

  let nsfwLowYield = false;
  let nsfwTriedGpt4 = false;

  console.log(`[WordSearch] Phase 1: Collecting ~${targetWordCount} unique raw words (max ${maxAttempts} attempts)...`);



  while (uniqueWords.size < targetWordCount && attempts < maxAttempts) {
    attempts++;
    
    // Get system prompt from the utility
    let systemPrompt, userPrompt;
    let modelToUse = OPENAI_MODEL;
    if (nsfw) {
      systemPrompt = `You are an expert in adult, NSFW, and slang vocabulary. ONLY use words from the following list for the puzzle: [${LDNOOBW.slice(0, 200).join(', ')} ...]. Avoid irrelevant, made-up, or non-sexual words. Output a JSON array. GOOD: [sex, dildo, sperm, ...] BAD: [bonefish, chernobyl, cappucino].`;
      userPrompt = `Generate ${batchSize} single-word adult/NSFW terms for a word search puzzle, using ONLY words from the provided list (LDNOOBW). Do NOT include irrelevant, non-sexual, or made-up words. Do NOT include any of these words already collected: [${Array.from(uniqueWords).join(', ')}]. Output a JSON array only.`;
      if (uniqueWords.size > 0) {
        const recentWords = Array.from(uniqueWords).slice(-100).join(', ');
        userPrompt += `\n\nDO NOT include any of these words you've already generated: [${recentWords}]`;
      }
      userPrompt += `\n\nFormat your response as a valid JSON array only: [\"word1\", \"word2\", ...]. No other text.`;
      // If low yield and not yet tried, switch to GPT-4
      if (nsfwLowYield && !nsfwTriedGpt4) {
        modelToUse = OPENAI_MODEL_NSFW;
        nsfwTriedGpt4 = true;
        console.log('[WordSearch] Switching to GPT-4 for NSFW due to low yield.');
      }
    } else {
      systemPrompt = getWordSearchPrompt(description, puzzles, wordsPerPuzzle);
      userPrompt = `Generate ${batchSize} single-word terms related to: "${description}"

RULES:
- Each word must contain ONLY letters a-z (no spaces, hyphens, numbers, or special characters)
- Each word must be 3-20 characters long
- Words must be relevant to the theme
- DO NOT combine words (e.g. no "sexytalk" - keep "sexy" and "talk" separate)
- Each word should be a distinct concept
- DO NOT invent or make up any words. If you are unsure if a word is real, SKIP IT.
- VERY IMPORTANT: Format your response as a JSON array like this EXACTLY: ["word1", "word2", "word3", ...]
- INCLUDE AT LEAST 200 WORDS in your response
- DO NOT include any of these words (already collected): [${Array.from(uniqueWords).join(', ')}]
- DO NOT include any explanations, markdown formatting, or text outside the JSON array`;
      if (uniqueWords.size > 0) {
        const recentWords = Array.from(uniqueWords).slice(-100).join(', ');
        userPrompt += `\n\nDO NOT include any of these words you've already generated: [${recentWords}]`;
      }
      userPrompt += `\n\nFormat your response as a valid JSON array only: ["word1", "word2", ...]. No other text.`;
    }
    // Use correct model for this attempt
    llm.modelName = modelToUse;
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
  let filteredWords;
  let filteredOut = 0;
  if (!nsfw) {
    console.log(`[WordSearch] Phase 2: Dictionary filtering of ${candidateWords.length} words...`);
    filteredWords = await filterDictionaryWords(candidateWords);
    filteredOut = candidateWords.length - filteredWords.length;
    if (filteredOut > 0) {
      console.warn(`[WordSearch] Filtered out ${filteredOut} non-dictionary words before deduplication.`);
    }
    if (filteredWords.length < desiredCount * 0.8) {
      const warning = `Too few valid words after filtering (${filteredWords.length}/${desiredCount}). Only returning valid words.`;
      return {
        words: filteredWords,
        warning
      };
    }
    // Skip semantic deduplication if we barely have enough words
    if (filteredWords.length <= desiredCount * 1.05) {
      console.log(`[WordSearch] Skipping semantic deduplication - word count (${filteredWords.length}) too close to target (${desiredCount})`);
      let warning = undefined;
      if (filteredOut > 0) {
        warning = `Filtered out ${filteredOut} non-dictionary words. Returned only valid words.`;
      }
      if (filteredWords.length < desiredCount) {
        warning = (warning ? warning + ' ' : '') + `Only generated ${filteredWords.length} of ${desiredCount} requested words after filtering.`;
      }
      return {
        words: filteredWords,
        warning
      };
    }
  } else {
    // NSFW mode: skip dictionary filtering, allow all candidate words
    // NSFW mode: do not filter, just use all candidate words
    filteredWords = candidateWords;
    console.log(`[WordSearch] NSFW mode: Using all ${filteredWords.length} words (no LDNOOBW filtering).`);
  }
  // Use filtered words for semantic deduplication
  const candidateWordsFiltered = filteredWords;
  
  // Get embeddings for semantic comparison
  const embeddings = await getEmbeddings(candidateWords, openai);
  if (!embeddings) {
    console.warn(`[WordSearch] Embedding generation failed. Falling back to simple deduplication.`);
    // Always return all candidate words if embeddings fail
    return {
      words: candidateWords,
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
  
  // Finalize results - include ALL unique words, do not truncate
  let finalWords = semanticUniqueWords;

  // --- STEP: Split concatenated words and format with hyphens ---
  // Use a simple split/merge utility for now (expand as needed)
  function splitConcatenated(word) {
    // Example: sugar mommy -> sugar-mommy, sugarmommy -> sugar-mommy (if both are real words or known slang)
    // This is a naive implementation, can be replaced with a more robust one or AI-based
    const knownCompounds = [
      'sugar mommy', 'sugar daddy', 'cream pie', 'cum shot', 'golden shower', 'gang bang', 'deep throat', 'hand job', 'rim job', 'blow job', 'doggy style', 'reverse cowgirl', 'butt plug', 'booty call', 'pole dancer', 'strip club', 'phone sex', 'sex toy', 'sex shop', 'sex worker', 'sex tape', 'sex symbol', 'sex addict', 'sex scene', 'sex party', 'sex appeal', 'sex change', 'sex drive', 'sex education', 'sex goddess', 'sex kitten', 'sex machine', 'sex maniac', 'sex object', 'sex offender', 'sex pistols', 'sex therapist', 'sex tourism', 'sex trade', 'sex trafficking', 'sexually transmitted', 'sexual harassment', 'sexual assault', 'sexual abuse', 'sexual health', 'sexual orientation', 'sexual preference', 'sexual tension', 'sexuality', 'strip tease', 'strip poker', 'strip search', 'strip show', 'striptease', 'lap dance', 'lap dancer', 'lap dancing'
    ];
    for (const phrase of knownCompounds) {
      const noSpace = phrase.replace(/\s+/g, '');
      if (word.toLowerCase() === noSpace) {
        return phrase.replace(/\s+/g, '-');
      }
    }
    // If word contains a known compound as substring
    for (const phrase of knownCompounds) {
      const noSpace = phrase.replace(/\s+/g, '');
      if (word.toLowerCase().includes(noSpace)) {
        return word.toLowerCase().replace(noSpace, phrase.replace(/\s+/g, '-'));
      }
    }
    // If it's already multiword, join with hyphen
    if (word.includes(' ')) return word.replace(/\s+/g, '-');
    return word;
  }
  finalWords = finalWords.map(splitConcatenated);

  // --- STEP: Validate and replenish with ChatGPT (two-step, relaxed) ---
  // 1. Validate the list with a relaxed prompt
  let validatedWords = finalWords;
  let replenishWords = [];
  if (finalWords.length < desiredCount) {
    const validatePrompt = `You are an expert in slang, NSFW, and adult vocabulary. Here is a list of words for an adult word search puzzle. Please:
- Remove ONLY words that are obviously not real or invented (e.g., typos, non-words, or words that are clearly not English or not real slang).
- KEEP all slang, edgy, sexual, or borderline words, even if they are vulgar or obscure.
- Be extremely permissive: only remove clear mistakes or hallucinations.
- Do NOT explain or comment, just return the filtered list as a JSON array (hyphenate multiword phrases, e.g., "sugar-mommy").

Words:
${JSON.stringify(finalWords)}

Return ONLY the JSON array.`;
    try {
      console.log(`[WordSearch] Validation LLM call: sending ${finalWords.length} words to GPT for final filtering/replenish`);
      const beforeValidationSet = new Set(finalWords);
      const validateRes = await llm.call([
        { role: 'system', content: 'You are an expert in adult/NSFW vocabulary and word games.' },
        { role: 'user', content: validatePrompt }
      ]);
      const content = validateRes.content.trim();
      const startIdx = content.indexOf('[');
      const endIdx = content.lastIndexOf(']');
      if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
        const jsonContent = content.substring(startIdx, endIdx + 1);
        validatedWords = JSON.parse(jsonContent);
      }
      // Log which words were removed by validation
      const afterValidationSet = new Set(validatedWords);
      const removedWords = finalWords.filter(w => !afterValidationSet.has(w));
      if (removedWords.length > 0) {
        console.log(`[WordSearch] Words removed by validation:`, removedWords);
      } else {
        console.log(`[WordSearch] No words removed by validation.`);
      }
      console.log(`[WordSearch] Validation LLM call END: received ${validatedWords.length} words after validation/replenish`);
    } catch (e) {
      console.warn('[WordSearch] ChatGPT validation failed:', e.message);
      validatedWords = finalWords;
    }
  }
  // 2. If the validated list is short, ask ChatGPT to replenish
  if (validatedWords.length < desiredCount) {
    const missing = desiredCount - validatedWords.length;
    const replenishPrompt = `Suggest ${missing * 3} additional, highly relevant, real, and theme-appropriate words for an adult/NSFW word search puzzle. Do NOT include any of these words: [${validatedWords.join(', ')}].
Format your answer as a JSON array of words, hyphenating multiword phrases.`;
    try {
      const replenishRes = await llm.call([
        { role: 'system', content: 'You are an expert in adult/NSFW vocabulary and word games.' },
        { role: 'user', content: replenishPrompt }
      ]);
      const content = replenishRes.content.trim();
      const startIdx = content.indexOf('[');
      const endIdx = content.lastIndexOf(']');
      if (startIdx !== -1 && endIdx !== -1 && endIdx > startIdx) {
        const jsonContent = content.substring(startIdx, endIdx + 1);
        replenishWords = JSON.parse(jsonContent);
      }
    } catch (e) {
      console.warn('[WordSearch] ChatGPT replenish failed:', e.message);
      replenishWords = [];
    }
  }
  // Merge and deduplicate all validated and replenished words (do not slice or truncate)
  let mergedFinal = Array.from(new Set([...(validatedWords || []), ...(replenishWords || [])]));
  finalWords = mergedFinal;
  // Only log the final count after all validation/replenishment
  console.log(`[WordSearch] Final word count after validation/replenish: ${finalWords.length} (requested: ${desiredCount})`);
  if (finalWords.length < Math.floor(desiredCount * 0.8)) {
    console.warn(`[WordSearch] Warning: Final word count is less than 80% of requested!`);
  }


  let warning = undefined;
  if (finalWords.length < desiredCount) {
    warning = `Only generated ${finalWords.length} of ${desiredCount} requested words after ${attempts} attempts and ChatGPT validation.`;
    console.warn(`[WordSearch] Warning: ${warning}`);
  }

  // Always return the full finalWords array, even if it exceeds desiredCount
  return {
    words: finalWords,
    warning
  };
}

module.exports = { generateWordSearchPuzzles };
