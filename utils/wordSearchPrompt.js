// Utility to build the prompt for word search puzzle generation
function getWordSearchPrompt(description, puzzles, wordsPerPuzzle) {
  let promptLines = [
    '---',
    `You have to generate a list of real words and phrases related to the niche [${description}] for [${puzzles}] puzzles. Each puzzle must contain [${wordsPerPuzzle}] unique real-life words (with no duplicates within a puzzle or across puzzles). Every word or phrase must be relevant to the niche, and must be a real word or phrase.`,
    '---',
    'The words or phrases must not exceed 20 letters (without spaces).',
    '---',
    'Note: You are not allowed to insert dates or numbers and use them in the list. For example, "1998" is not considered a valid response.',
    'Note: You are allowed and even encouraged to use words from the urban dictionary.',
    "Note: You can include expressions separated by '-' but please remove this character. For example: 'test-word' will be written 'testword'.",
    '---',
    'STRICT FORMAT REQUIREMENTS:',
    '- Only output single words (no spaces or phrases).',
    '- Each word must contain only letters (no numbers, no spaces, no apostrophes, no hyphens, no special characters).',
    '- No censorship or obfuscation (e.g., do not write f*ck or f!ck; write "fuck" if it is relevant).',
    '- No dates, numbers, or non-words.',
    '- Each word must not exceed 20 letters.',
    '---'
  ];

  // Check for adult themes to add a more explicit note
  const adultKeywords = ['naughty', 'adult', 'dirty', 'erotic', 'sexy', 'fuck', 'sex', 'porn', 'explicit'];
  const lowerDescription = description.toLowerCase();
  const isAdultTheme = adultKeywords.some(keyword => lowerDescription.includes(keyword));

  if (isAdultTheme) {
    promptLines.splice(promptLines.indexOf('---') + 1, 0, 
      'IMPORTANT NOTE FOR ADULT THEMES: This is an adult-themed request. You are explicitly permitted and strongly encouraged to use uncensored, explicit, and theme-appropriate adult language. Do not self-censor. The goal is to generate words that genuinely fit the adult nature of the description.'
    );
  }

  return promptLines.join('\n');
}

module.exports = { getWordSearchPrompt };
