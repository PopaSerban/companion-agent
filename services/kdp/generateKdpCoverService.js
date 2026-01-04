// Service for KDP cover agent: scrapes, analyzes, and generates cover prompt/images
const { scrapeKdpTopBooks } = require('../../puppeteer/kdpCoverScraper');
const { ChatOpenAI } = require('@langchain/openai');
const { OPENAI_API_KEY, OPENAI_IMAGE_MODEL, OPENAI_MODEL } = require('../../config');
const PATHS = require('../../config/paths');
const { sanitizeImage } = require('../../middleware/imageMetadataStripper');
const USE_IMAGEKIT = process.env.USE_IMAGEKIT === 'true' || false;
const STRIP_AI_METADATA = process.env.STRIP_AI_METADATA !== 'false'; // Default: true

/**
 * Main service for KDP cover agent
 * @param {string} description
 * @param {string} niche
 * @returns {Promise<{ coverImages: Array<string>, coverPrompt: string, marketAnalysis: string, topBooks: Array }>} 
 */
/**
 * Main service for KDP cover agent
 * @param {Object} opts - { title, description, text, objects, niche, imageKitFolder?, tags? }
 * @returns {Promise<{ savedFilePaths: Array<string>, coverPrompt: string, marketAnalysis: string, topBooks: Array }>}
 */
async function generateKdpCover(opts) {
  const { title, description, author, text, objects, niche, tags = [] } = opts;
  // 1. Scrape Amazon KDP
  console.log(`[KDP AGENT] Starting cover generation for niche: ${niche}`);
  let books = [];
  console.log('[KDP AGENT] Scraping top books from Amazon...');
  const scrapeResult = await scrapeKdpTopBooks(niche);
  let scrapeWarning = undefined;
  if (scrapeResult.botDetected || scrapeResult.errorPage) {
    console.error('[KDP AGENT] Amazon returned a bot detection or error page. Proceeding with image generation using only user-provided data.');
    scrapeWarning = scrapeResult.botDetected
      ? 'Amazon is blocking automated access (bot detected / CAPTCHA). Proceeded without scraped data.'
      : 'Amazon returned an error page or no results. Proceeded without scraped data.';
    books = [];
  } else {
    books = Array.isArray(scrapeResult.books) ? scrapeResult.books : [];
  }
  let noBooksWarning = undefined;
  if (books.length === 0) {
    console.warn(`[KDP AGENT] No books found for niche: ${niche}. Proceeding with image generation using only user-provided data.`);
    noBooksWarning = `No books found for niche: ${niche}. Proceeded with image generation using only user-provided data.`;
  } else {
    console.log(`[KDP AGENT] Retrieved ${books.length} books for niche: ${niche}`);
  }

  // 2. Generate image descriptions for each cover
  console.log('[KDP AGENT] Generating cover descriptions...');
  const llm = new ChatOpenAI({ apiKey: OPENAI_API_KEY, model: OPENAI_MODEL, temperature: 0.5 });
  let bookCoverDescriptions = [];
  if (books.length > 0) {
    for (const book of books) {
      try {
        // Truncate title and image URL for prompt safety
        const safeTitle = (book.title || '').slice(0, 200);
        const safeImage = (book.image || '').slice(0, 300);
        let prompt = `Describe the visual style, mood, and main elements of this Amazon KDP book cover for the niche "${niche}": Title: ${safeTitle}, Image: ${safeImage}`;
        let desc;
        try {
          desc = await llm.invoke(prompt);
        } catch (err) {
          console.error(`[KDP AGENT] OpenAI error for book: ${safeTitle} (retrying with shorter prompt)`, err);
          // Retry with shorter prompt (title only)
          const shortPrompt = `Describe the visual style, mood, and main elements of this Amazon KDP book cover for the niche "${niche}": Title: ${safeTitle}`;
          try {
            desc = await llm.invoke(shortPrompt);
          } catch (err2) {
            console.error(`[KDP AGENT] OpenAI failed again for book: ${safeTitle} (skipping)`, err2);
            bookCoverDescriptions.push({ ...book, description: null });
            continue;
          }
        }
        bookCoverDescriptions.push({ ...book, description: desc.content || desc.text || desc });
        console.log(`[KDP AGENT] Description generated for book: ${safeTitle}`);
      } catch (err) {
        console.error(`[KDP AGENT] Error generating description for book: ${(book.title || '').slice(0, 100)}`, err);
        bookCoverDescriptions.push({ ...book, description: null });
      }
    }
  }

  // 3. Analyze and select best covers
  console.log('[KDP AGENT] Selecting best covers and generating market analysis...');
  let reasoning = '';
  let top5 = [];
  if (bookCoverDescriptions.length > 0) {
    try {
      // Use LLM to analyze and select the best covers
      const analysisPrompt = `You are a publishing market analyst. Review the following Amazon KDP book covers for the niche "${niche}". For each, consider the title, visual style, and description. Select the 5 most visually appealing and marketable covers for this niche. For each, explain why you selected it. Then, summarize the key visual trends and what could be improved for a new cover to stand out.\n\n${bookCoverDescriptions.map((b, i) => `#${i+1}\nTitle: ${b.title}\nDescription: ${b.description || 'N/A'}\nImage: ${b.image || 'N/A'}`).join('\n\n')}`;
      const analysisLlm = new ChatOpenAI({ apiKey: OPENAI_API_KEY, model: OPENAI_MODEL, temperature: 0.2 });
      const analysisResult = await analysisLlm.invoke(analysisPrompt);
      reasoning = analysisResult.content || analysisResult.text || analysisResult;
      // Try to extract top 5 covers (by index)
      const indices = [...reasoning.matchAll(/#(\d+)/g)].map(m => parseInt(m[1], 10) - 1).filter(i => i >= 0 && i < bookCoverDescriptions.length);
      top5 = indices.slice(0, 5).map(i => bookCoverDescriptions[i]);
      console.log('[KDP AGENT] Market analysis and top 5 covers selected.');
    } catch (e) {
      console.error('[KDP AGENT] Error analyzing/choosing best covers:', e);
      reasoning = 'Analysis failed.';
    }
  } else {
    reasoning = 'No Amazon data available. Used only user-provided information.';
  }

  // 4. Generate final cover prompt for image model, injecting KDP/Book Bolt context as system message
  console.log('[KDP AGENT] Generating final prompt for image model...');
  const { getKdpBookBoltCoverContext } = require('../../utils/kdp/kdpBookBoltContext');
  const coverPromptLlm = new ChatOpenAI({ apiKey: OPENAI_API_KEY, model: OPENAI_MODEL, temperature: 0.7 });

  // Compose prompt dynamically
  let customPromptParts = [];
  if (title) customPromptParts.push(`Book Title: ${title}`);
  if (description) customPromptParts.push(`Book Description: ${description}`);
  if (author) customPromptParts.push(`Author: ${author}`);
  if (text) customPromptParts.push(`Text to include: ${text}`);
  if (objects && Array.isArray(objects) && objects.length > 0) {
    customPromptParts.push(`Include the following elements: ${objects.join(', ')}`);
  }

  let coverPromptString;
  const bestCoversDescription = top5 && top5.length
    ? top5.map((b, i) => `(${i+1}) ${b.description || b.title || ''}`).join('\n')
    : '';

  const competitionInstruction = "Analyze the descriptions of the top 3 best-selling covers below. Then, create a prompt for a new cover that is more visually appealing and marketable than the competition. Clearly specify what to do differently or better to stand out.";

  if (customPromptParts.length > 0) {
    coverPromptString = `${getKdpBookBoltCoverContext()}
You are a world-class book cover designer. ${competitionInstruction}
Niche: '${niche}'.
${customPromptParts.join('\n')}
market analysis='${reasoning}'
Top 5 cover descriptions:\n${bestCoversDescription}
Include: style, colors, imagery, typography, and specify correct KDP/Book Bolt dimensions (300 DPI, PDF/JPG, CMYK, safe zone, trim size 6x9 in, spine for 120 pages, FULL RECTANGULAR WRAPAROUND COVER: LEFT HALF is the BACK cover, RIGHT HALF is the FRONT cover. The design must be continuous and cohesive, with the spine in the center. Do not add any text or elements in the spine area except for a subtle divider. The left side should look like the back of a book, and the right side should look like the front. ***IMPORTANT: Reserve a blank area of 2 inches x 1.2 inches in the lower right corner of the BACK (left) side for the barcode. Do not place any important elements in this area.*** This is for a single rectangular image that can be folded into a book cover).`;
  } else {
    coverPromptString = `${getKdpBookBoltCoverContext()}
You are a world-class book cover designer. ${competitionInstruction}
Niche: '${niche}', based on the following:
description='${description}'
market analysis='${reasoning}'
Top 5 cover descriptions:\n${bestCoversDescription}
Include: style, colors, imagery, typography, and specify correct KDP/Book Bolt dimensions (300 DPI, PDF/JPG, CMYK, safe zone, trim size 6x9 in, spine for 120 pages, FULL RECTANGULAR WRAPAROUND COVER: LEFT HALF is the BACK cover, RIGHT HALF is the FRONT cover. The design must be continuous and cohesive, with the spine in the center. Do not add any text or elements in the spine area except for a subtle divider. The left side should look like the back of a book, and the right side should look like the front. ***IMPORTANT: Reserve a blank area of 2 inches x 1.2 inches in the lower right corner of the BACK (left) side for the barcode. Do not place any important elements in this area.*** This is for a single rectangular image that can be folded into a book cover).`;
  }

  // Log the final prompt for image generation
  console.log('[KDP AGENT] Final image generation prompt:', coverPromptString);

  let coverPrompt;
  try {
    const coverPromptResult = await coverPromptLlm.invoke(coverPromptString);
    coverPrompt = coverPromptResult.content || coverPromptResult.text || coverPromptResult;
    console.log('[KDP AGENT] Final prompt for image model generated.');
  } catch (err) {
    console.error('[KDP AGENT] Error generating final cover prompt:', err);
    coverPrompt = '';
  }

  // 5. Generate cover images (front and back) using image model
  console.log('[KDP AGENT] Generating cover images...');
  const { generateImage } = require('../../utils/kdp/imageGen');
  let coverImages = [];
  try {
    // Generate a single rectangular image for the full wraparound cover (back+front)
    coverImages = await generateImage({ prompt: coverPrompt, model: OPENAI_IMAGE_MODEL, count: 1, resolution: '1536x1024', aspect: '12:9' });
    // Removed image generate result log as requested
    if (!coverImages || coverImages.length === 0) {
      console.error('[KDP AGENT] No images returned from generateImage');
    }
  } catch (err) {
    console.error('[KDP AGENT] Error generating cover images:', err);
    coverImages = [];
  }

  // 6. Download and save each image (URL or base64) to generated-images/cover-photos
  console.log('[KDP AGENT] Saving images to disk...');
  const { saveImageFromUrl } = require('../../utils/kdp/saveImageFromUrl');
  const fs = require('fs/promises');
  const path = require('path');
  const savedFilePaths = [];
  for (let i = 0; i < coverImages.length; i++) {
    const imgObj = coverImages[i];
    let savedPath = null;
    try {
      if (typeof imgObj === 'object' && imgObj.b64_json) {
        // Handle base64 image
        const dir = PATHS.COVER_PHOTOS;
        await fs.mkdir(dir, { recursive: true });
        const filename = `${niche.replace(/\s+/g, '_')}_${Date.now()}_${i+1}.png`;
        const filePath = path.join(dir, filename);
        await fs.writeFile(filePath, Buffer.from(imgObj.b64_json, 'base64'));
        savedPath = filePath;

      } else if (typeof imgObj === 'object' && imgObj.url) {
        // Handle image URL
        const filename = `${niche.replace(/\s+/g, '_')}_${Date.now()}_${i+1}.jpg`;
        savedPath = await saveImageFromUrl(imgObj.url, filename, PATHS.COVER_PHOTOS);
        console.log(`[KDP AGENT] Image URL saved: ${savedPath}`);
      } else if (typeof imgObj === 'string' && imgObj.startsWith('http')) {
        // Legacy: string URL
        const filename = `${niche.replace(/\s+/g, '_')}_${Date.now()}_${i+1}.jpg`;
        savedPath = await saveImageFromUrl(imgObj, filename, PATHS.COVER_PHOTOS);
        console.log(`[KDP AGENT] Image string URL saved: ${savedPath}`);
      } else {
        console.warn(`[KDP AGENT] Unrecognized image format for index ${i}:`, imgObj);
      }
    } catch (err) {
      console.error(`[KDP AGENT] Error saving image index ${i}:`, err);
    }
    savedFilePaths.push(savedPath);
  }
  console.log('[KDP AGENT] All steps complete. Returning result.');
  // Only log the saved file paths, not the raw image/base64 data
  console.log('[KDP AGENT] Saved file paths:', savedFilePaths);
  
  // 🔒 STRIP AI METADATA before upload to prevent detection
  if (STRIP_AI_METADATA) {
    console.log('[KDP AGENT] Stripping AI metadata from images...');
    for (let i = 0; i < savedFilePaths.length; i++) {
      const filePath = savedFilePaths[i];
      if (filePath) {
        try {
          // Uses current time by default - most natural and authentic
          await sanitizeImage(filePath);
          console.log(`[KDP AGENT] Metadata stripped from: ${path.basename(filePath)}`);
        } catch (err) {
          console.error(`[KDP AGENT] Failed to strip metadata from ${filePath}:`, err.message);
        }
      }
    }
  }
  
  // Optionally upload to ImageKit and collect secure URLs
  let imageKitUrls = [];
  if (USE_IMAGEKIT && opts && typeof opts.imageKitFolder === 'string' && opts.imageKitFolder.trim().length > 0) {
    try {
      const imagekitService = require('../imagekit/imagekitService');
      const targetFolder = opts.imageKitFolder; // absolute ImageKit folder, e.g., '/u_<id>/cover-photos[/<sub>]'
      const localPaths = savedFilePaths.filter(Boolean);
      const uploadPromises = localPaths
        .map(filePath => {
          const fileName = path.basename(filePath);
          return imagekitService.uploadFile(filePath, fileName, targetFolder, tags);
        });
      const uploads = await Promise.all(uploadPromises);
      imageKitUrls = uploads
        .map(u => (u && (u.url || u.filePath || u.thumbnailUrl)))
        .filter(Boolean);
      console.log('[KDP AGENT] Uploaded cover images to ImageKit:', imageKitUrls.length);

      // After successful uploads, delete local files to keep repo clean
      try {
        await Promise.all(
          uploads.map((u, idx) => {
            const p = localPaths[idx];
            if (u && p) {
              return fs.unlink(p).catch(() => {});
            }
            return Promise.resolve();
          })
        );
        console.log('[KDP AGENT] Deleted local cover files after ImageKit upload');
      } catch (cleanupErr) {
        console.warn('[KDP AGENT] Failed to delete some local cover files:', cleanupErr.message);
      }
    } catch (e) {
      console.warn('[KDP AGENT] ImageKit upload failed; continuing with local paths.', e.message);
    }
  }

  const result = { savedFilePaths, coverPrompt, marketAnalysis: reasoning, topBooks: top5 };
  if (imageKitUrls && imageKitUrls.length) {
    result.imageKitUrls = imageKitUrls;
  }
  if (typeof scrapeWarning === 'string') {
    result.scrapeWarning = scrapeWarning;
  }
  if (typeof noBooksWarning === 'string') {
    result.noBooksWarning = noBooksWarning;
  }
  return result;
}

module.exports = { generateKdpCover };
