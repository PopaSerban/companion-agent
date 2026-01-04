const { scrapeKdpTopBooks } = require('../../puppeteer/kdpCoverScraper');
const { ChatOpenAI } = require('@langchain/openai');
const { OPENAI_API_KEY, OPENAI_MODEL } = require('../../config');
const { editImagesWithNanoBanana } = require('../fal/falImageService');
const path = require('path');
const fs = require('fs/promises');
const axios = require('axios');
const PATHS = require('../../config/paths');
const { sanitizeImage } = require('../../middleware/imageMetadataStripper');

const USE_IMAGEKIT = process.env.USE_IMAGEKIT === 'true' || false;
const STRIP_AI_METADATA = process.env.STRIP_AI_METADATA !== 'false'; // Default: true

const TEMPLATE_DIMENSIONS = {
  '8.5x11': { width: 5256, height: 3413, name: '8.5" × 11"', file: 'template_8.5x11_upscaled.png' },
  '8x10': { width: 4891, height: 3075, name: '8" × 10"', file: 'template_8x10_upscaled.png' },
  '6x9': { width: 3691, height: 2775, name: '6" × 9"', file: 'template_6x9_upscaled.png' },
  '7x10': { width: 4291, height: 3075, name: '7" × 10"', file: 'template_7x10_upscaled.png' },
  '5x8': { width: 3091, height: 2475, name: '5" × 8"', file: 'template_5x8_upscaled.png' }
};

/**
 * Generate book cover using fal.ai nano-banana-pro/edit
 * @param {Object} opts - Generation options
 * @returns {Promise<Object>} - Generated cover result
 */
async function generateFalBookCover(opts) {
  const {
    niche,
    author,
    title,
    subtitle,
    coverDescription,
    frontObjects = [],
    backObjects = [],
    coverDimension = '6x9',
    folder,
    imageKitFolder,
    tags = [],
    referenceImages = [],
    enableWebSearch = true
  } = opts;

  console.log(`[FAL BOOK COVER] Starting generation for: ${title} by ${author}`);
  console.log(`[FAL BOOK COVER] Niche: ${niche}, Dimension: ${coverDimension}`);

  // 1. Validate template dimension
  const templateConfig = TEMPLATE_DIMENSIONS[coverDimension];
  if (!templateConfig) {
    throw new Error(`Invalid cover dimension: ${coverDimension}. Valid options: ${Object.keys(TEMPLATE_DIMENSIONS).join(', ')}`);
  }

  // 2. Get template image path
  const templatePath = path.join(__dirname, '../../assets/kdp-templates/upscaled', templateConfig.file);
  
  try {
    await fs.access(templatePath);
  } catch (err) {
    throw new Error(`Template file not found: ${templateConfig.file}`);
  }

  // 3. Scrape Amazon for niche research (only if web search enabled)
  let books = [];
  let scrapeWarning = null;
  
  if (enableWebSearch) {
    console.log('[FAL BOOK COVER] Web search ENABLED - Researching Amazon for niche insights...');
    try {
      books = await scrapeKdpTopBooks(niche);
      console.log(`[FAL BOOK COVER] Found ${books.length} books for niche analysis`);
    } catch (err) {
      console.warn('[FAL BOOK COVER] Amazon scraping failed:', err.message);
      scrapeWarning = 'Amazon scraping unavailable. Generating based on user specifications.';
    }
  } else {
    console.log('[FAL BOOK COVER] Web search DISABLED - Skipping Amazon research');
  }

  // 4. Analyze top covers with LLM (only if we have books)
  const llm = new ChatOpenAI({ apiKey: OPENAI_API_KEY, model: OPENAI_MODEL, temperature: 0.3 });
  
  let marketAnalysis = '';
  let topCovers = [];
  
  if (books.length > 0) {
    console.log('[FAL BOOK COVER] Analyzing market trends...');
    const bookDescriptions = books.slice(0, 10).map((b, i) => 
      `#${i + 1}: "${b.title}" - Image: ${b.image || 'N/A'}`
    ).join('\n');

    const analysisPrompt = `You are a book cover design analyst. Analyze these top-selling Amazon KDP books in the "${niche}" niche:

${bookDescriptions}

Provide:
1. Key visual trends (colors, typography, imagery)
2. What makes these covers successful
3. Recommendations for standing out while fitting the niche

Keep analysis concise (max 200 words).`;

    try {
      const analysisResult = await llm.invoke(analysisPrompt);
      marketAnalysis = analysisResult.content || analysisResult.text || '';
      topCovers = books.slice(0, 5);
      console.log('[FAL BOOK COVER] Market analysis complete');
    } catch (err) {
      console.error('[FAL BOOK COVER] Analysis failed:', err.message);
      marketAnalysis = 'Market analysis unavailable.';
    }
  } else {
    marketAnalysis = 'No Amazon data available. Design based on user specifications.';
  }

  // 5. Build comprehensive prompt for nano-banana-pro/edit
  console.log('[FAL BOOK COVER] ========================================');
  console.log('[FAL BOOK COVER] GENERATING COVER DESIGN PROMPT');
  console.log('[FAL BOOK COVER] ========================================');
  
  const promptParts = [];
  
  // System context
  promptParts.push(`Create a professional, print-ready book cover design for Amazon KDP.`);
  promptParts.push(`Book: "${title}" by ${author}`);
  if (subtitle) promptParts.push(`Subtitle: "${subtitle}"`);
  promptParts.push(`Niche: ${niche}`);
  promptParts.push(`Template: ${templateConfig.name} (${templateConfig.width}x${templateConfig.height}px @ 300 DPI)`);
  
  console.log('[FAL BOOK COVER] Book Info:');
  console.log(`  - Title: "${title}"`);
  console.log(`  - Author: ${author}`);
  console.log(`  - Niche: ${niche}`);
  if (subtitle) console.log(`  - Subtitle: "${subtitle}"`);
  console.log(`  - Template: ${templateConfig.name} (${templateConfig.width}x${templateConfig.height}px)`);
  
  // Cover description
  if (coverDescription) {
    promptParts.push(`\nDesign Brief: ${coverDescription}`);
    console.log('[FAL BOOK COVER] Design Brief:', coverDescription);
  }
  
  // Front cover objects
  if (frontObjects.length > 0) {
    promptParts.push(`\nFRONT COVER must include: ${frontObjects.join(', ')}`);
    console.log('[FAL BOOK COVER] Front Cover Objects:', frontObjects);
  }
  
  // Back cover objects
  if (backObjects.length > 0) {
    promptParts.push(`\nBACK COVER must include: ${backObjects.join(', ')}`);
    console.log('[FAL BOOK COVER] Back Cover Objects:', backObjects);
  }
  
  // Market insights
  if (marketAnalysis && marketAnalysis !== 'No Amazon data available. Design based on user specifications.') {
    promptParts.push(`\nMarket Analysis:\n${marketAnalysis}`);
    console.log('[FAL BOOK COVER] Market Analysis Included: YES');
    console.log('[FAL BOOK COVER] Analysis Preview:', marketAnalysis.substring(0, 150) + '...');
  } else {
    console.log('[FAL BOOK COVER] Market Analysis Included: NO (using user specs only)');
  }
  
  // Design guidelines
  const backCoverContent = backObjects.length > 0 
    ? `\n  * Include these elements: ${backObjects.join(', ')}`
    : '\n  * Author bio or book description\n  * Testimonials/reviews';
  
  promptParts.push(`\nDESIGN REQUIREMENTS:
⚠️ CRITICAL INSTRUCTION - READ CAREFULLY ⚠️
This is an image EDITING task. You are given a template with guide lines and placeholder text. Your ONLY job is to COMPLETELY PAINT OVER this template with a finished book cover. The template is ONLY a canvas - you must replace EVERY SINGLE PIXEL with your design.

🚫 ABSOLUTELY FORBIDDEN - DO NOT DO THESE:
- DO NOT add presentation borders, frames, or mockup elements
- DO NOT add shadows, drop shadows, or 3D effects around the cover
- DO NOT add "before/after" comparisons
- DO NOT add explanatory text, labels, or annotations
- DO NOT leave ANY white space, margins, or padding around the design
- DO NOT show the template guides, lines, or measurements
- DO NOT create a "showcase" or "portfolio" style presentation
- DO NOT add background colors or patterns outside the cover area
- The output MUST be ONLY the book cover itself - nothing else

✅ MANDATORY EDGE-TO-EDGE COVERAGE:
- Paint from pixel 0,0 to pixel ${templateConfig.width},${templateConfig.height}
- ZERO margins, ZERO padding, ZERO borders
- Background imagery MUST touch all four edges
- This is NOT a mockup - this IS the final print file
- Every corner pixel must be part of the cover design
- The entire canvas is the cover - use ALL of it

📐 COVER STRUCTURE:
- WRAPAROUND format: LEFT = BACK cover | CENTER = SPINE | RIGHT = FRONT cover
- Spine width: 0.054" (minimal, subtle divider only)
- FRONT cover (RIGHT half):
  * Title: "${title}" (large, bold, professional typography)
  * Author: "${author}" (clear, readable)
  ${subtitle ? `* Subtitle: "${subtitle}"` : ''}
  * Main imagery/graphics
- BACK cover (LEFT half):${backCoverContent}
  * Barcode zone: LOWER RIGHT corner, 2" × 1.2" - keep clear of text/objects, background only

🗑️ TEMPLATE REMOVAL CHECKLIST:
Remove these COMPLETELY:
- "AUTHOR BIO" text
- "TESTIMONIALS" text  
- "Barcode Location & Size" text
- "SPINE (0.054")" text
- "BACK COVER" / "FRONT COVER" labels
- "Print-ready Wraparound" header
- ALL guide lines (white, red, any color)
- ALL measurement indicators
- ALL placeholder boxes
- ALL instructional text

✨ FINAL OUTPUT REQUIREMENTS:
- This must look like a FINISHED, PROFESSIONAL book cover
- Ready to send directly to printer - no editing needed
- No presentation elements - just the pure cover design
- Edge-to-edge artwork with no empty space
- Professional typography matching "${niche}" genre
- 300 DPI print quality
- CMYK color mode
- If you were to print this RIGHT NOW, it should look perfect

Remember: You are creating the ACTUAL book cover file, not a presentation of it. The output is the product itself.`);

  // Reference images context
  if (referenceImages.length > 0) {
    promptParts.push(`\nReference images provided for style inspiration (${referenceImages.length} images)`);
    console.log(`[FAL BOOK COVER] Reference Images: ${referenceImages.length} provided`);
  } else {
    console.log('[FAL BOOK COVER] Reference Images: None provided');
  }

  const finalPrompt = promptParts.join('\n');
  
  console.log('[FAL BOOK COVER] ========================================');
  console.log('[FAL BOOK COVER] FINAL PROMPT (Full):');
  console.log('[FAL BOOK COVER] ========================================');
  console.log(finalPrompt);
  console.log('[FAL BOOK COVER] ========================================');
  console.log(`[FAL BOOK COVER] Prompt Length: ${finalPrompt.length} characters`);
  console.log('[FAL BOOK COVER] ========================================');

  // 6. Prepare image URLs for nano-banana-pro/edit
  const imageUrls = [];
  
  // Add template as base64 data URI
  const templateBuffer = await fs.readFile(templatePath);
  const templateBase64 = `data:image/png;base64,${templateBuffer.toString('base64')}`;
  imageUrls.push(templateBase64);
  
  // Add reference images if provided
  for (const refImg of referenceImages) {
    if (typeof refImg === 'string' && refImg.startsWith('http')) {
      imageUrls.push(refImg);
    } else if (typeof refImg === 'string' && refImg.startsWith('data:')) {
      imageUrls.push(refImg);
    }
  }

  console.log(`[FAL BOOK COVER] Using ${imageUrls.length} images (1 template + ${referenceImages.length} references)`);

  // 7. Generate cover with nano-banana-pro/edit
  console.log('[FAL BOOK COVER] ========================================');
  console.log('[FAL BOOK COVER] CALLING FAL.AI NANO-BANANA-PRO/EDIT');
  console.log('[FAL BOOK COVER] ========================================');
  console.log('[FAL BOOK COVER] Configuration:');
  console.log(`  - Model: fal-ai/nano-banana-pro/edit`);
  console.log(`  - Resolution: 4K (highest quality)`);
  console.log(`  - Output Format: PNG`);
  console.log(`  - Web Search: ENABLED`);
  console.log(`  - Image Count: ${imageUrls.length} (1 template + ${referenceImages.length} references)`);
  console.log('[FAL BOOK COVER] ========================================');
  console.log('[FAL BOOK COVER] WEB SEARCH STATUS:');
  if (enableWebSearch) {
    console.log(`  Status: ENABLED`);
    console.log(`  Niche: "${niche}"`);
    console.log(`  Expected Search: "Amazon ${niche} book covers"`);
    console.log(`  Purpose: Find reference images from top-selling books in this niche`);
  } else {
    console.log(`  Status: DISABLED`);
    console.log(`  Generation: Based on user specifications and reference images only`);
  }
  console.log('[FAL BOOK COVER] ========================================');
  
  const editResult = await editImagesWithNanoBanana({
    prompt: finalPrompt,
    imageUrls,
    resolution: '4K', // Use 4K for highest quality
    outputFormat: 'png',
    enableWebSearch // Use flag from user request
  });

  console.log('[FAL BOOK COVER] ========================================');
  console.log('[FAL BOOK COVER] GENERATION COMPLETE');
  console.log('[FAL BOOK COVER] ========================================');
  console.log('[FAL BOOK COVER] Result:');
  console.log(`  - Images Generated: ${editResult.images ? editResult.images.length : 0}`);
  console.log(`  - Request ID: ${editResult.requestId || 'N/A'}`);
  console.log(`  - Description: ${editResult.description || 'N/A'}`);
  if (editResult.images && editResult.images.length > 0) {
    editResult.images.forEach((img, idx) => {
      console.log(`  - Image ${idx + 1}:`);
      console.log(`    URL: ${img.url}`);
      console.log(`    Size: ${img.width}x${img.height}px`);
      console.log(`    Format: ${img.contentType}`);
      if (img.fileSize) console.log(`    File Size: ${(img.fileSize / 1024 / 1024).toFixed(2)} MB`);
    });
  }
  console.log('[FAL BOOK COVER] ========================================');

  // 8. Download and save generated covers
  const savedFilePaths = [];
  const images = Array.isArray(editResult.images) ? editResult.images : [];
  
  for (let i = 0; i < images.length; i++) {
    const img = images[i];
    if (!img || !img.url) continue;

    try {
      const response = await axios.get(img.url, { responseType: 'arraybuffer' });
      const buffer = Buffer.from(response.data);
      
      const dir = PATHS.COVER_PHOTOS;
      await fs.mkdir(dir, { recursive: true });
      
      const timestamp = Date.now();
      const sanitizedTitle = title.replace(/[^a-z0-9]/gi, '_').substring(0, 30);
      const filename = `fal_cover_${sanitizedTitle}_${coverDimension}_${timestamp}_${i + 1}.png`;
      const filePath = path.join(dir, filename);
      
      await fs.writeFile(filePath, buffer);
      savedFilePaths.push(filePath);
      console.log(`[FAL BOOK COVER] Saved: ${filename}`);
    } catch (err) {
      console.error(`[FAL BOOK COVER] Failed to save image ${i}:`, err.message);
    }
  }

  // 8.5. 🔒 STRIP AI METADATA before upload
  if (STRIP_AI_METADATA && savedFilePaths.length > 0) {
    console.log('[FAL BOOK COVER] Stripping AI metadata from images...');
    for (const filePath of savedFilePaths) {
      try {
        // Uses current time by default - most natural and authentic
        await sanitizeImage(filePath);
        console.log(`[FAL BOOK COVER] Metadata stripped from: ${path.basename(filePath)}`);
      } catch (err) {
        console.error(`[FAL BOOK COVER] Failed to strip metadata from ${filePath}:`, err.message);
      }
    }
  }

  // 9. Upload to ImageKit if enabled
  let imageKitUrls = [];
  if (USE_IMAGEKIT && imageKitFolder && savedFilePaths.length > 0) {
    try {
      const imagekitService = require('../imagekit/imagekitService');
      const uploadPromises = savedFilePaths.map(filePath => {
        const fileName = path.basename(filePath);
        return imagekitService.uploadFile(filePath, fileName, imageKitFolder, tags);
      });
      
      const uploads = await Promise.all(uploadPromises);
      imageKitUrls = uploads
        .map(u => u && (u.url || u.filePath || u.thumbnailUrl))
        .filter(Boolean);
      
      console.log(`[FAL BOOK COVER] Uploaded ${imageKitUrls.length} images to ImageKit`);

      // Clean up local files after successful upload
      try {
        await Promise.all(
          uploads.map((u, idx) => {
            const p = savedFilePaths[idx];
            if (u && p) {
              return fs.unlink(p).catch(() => {});
            }
            return Promise.resolve();
          })
        );
        console.log('[FAL BOOK COVER] Cleaned up local files');
      } catch (cleanupErr) {
        console.warn('[FAL BOOK COVER] Cleanup warning:', cleanupErr.message);
      }
    } catch (uploadErr) {
      console.warn('[FAL BOOK COVER] ImageKit upload failed:', uploadErr.message);
    }
  }

  // 10. Return result
  const result = {
    savedFilePaths,
    coverPrompt: finalPrompt,
    marketAnalysis,
    topBooks: topCovers,
    templateUsed: templateConfig.name,
    dimensions: {
      width: templateConfig.width,
      height: templateConfig.height,
      dpi: 300
    },
    falResult: {
      description: editResult.description,
      requestId: editResult.requestId,
      imageCount: images.length
    }
  };

  if (imageKitUrls.length > 0) {
    result.imageKitUrls = imageKitUrls;
  }

  if (scrapeWarning) {
    result.scrapeWarning = scrapeWarning;
  }

  return result;
}

module.exports = { generateFalBookCover, TEMPLATE_DIMENSIONS };
