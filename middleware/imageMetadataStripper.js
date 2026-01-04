const sharp = require('sharp');
const fs = require('fs').promises;
const path = require('path');

/**
 * Strip ALL AI-generated metadata from images to prevent detection
 * 
 * Removes:
 * - EXIF data (Software, Make, Model, DateTime, UserComment, etc.)
 * - IPTC data (Creator, Credit, Source, Copyright)
 * - XMP data (CreatorTool, MetadataDate, AI namespaces)
 * - PNG text chunks (tEXt, iTXt, zTXt)
 * - ICC color profiles (AI service identifiers)
 * 
 * @param {string} inputPath - Path to original image
 * @param {string} outputPath - Path for cleaned image (optional, defaults to overwrite)
 * @returns {Promise<string>} - Path to cleaned image
 */
async function stripAIMetadata(inputPath, outputPath = null) {
  const cleanPath = outputPath || inputPath;
  
  try {
    const image = sharp(inputPath);
    const metadata = await image.metadata();
    
    // Determine format-specific handling
    const format = metadata.format;
    
    let pipeline = sharp(inputPath);
    
    if (format === 'png') {
      // PNG: Remove all chunks except critical ones (IHDR, IDAT, IEND)
      // Use maximum compression with no quality loss
      pipeline = pipeline.png({
        compressionLevel: 9,  // Max compression (0-9)
        palette: false,        // Don't convert to palette
        quality: 100,          // Max quality
        effort: 10             // Max effort (1-10)
      });
    } else if (format === 'jpeg' || format === 'jpg') {
      // JPEG: Lossless metadata removal with maximum quality
      pipeline = pipeline.jpeg({
        quality: 100,                    // Maximum quality
        chromaSubsampling: '4:4:4',      // No chroma subsampling (best quality)
        mozjpeg: true,                   // Use mozjpeg for better compression
        trellisQuantisation: true,       // Better compression
        overshootDeringing: true,        // Better quality
        optimizeScans: true              // Progressive optimization
      });
    } else if (format === 'webp') {
      // WebP: Lossless mode with metadata stripping
      pipeline = pipeline.webp({
        quality: 100,
        lossless: true,
        effort: 6  // Max effort for lossless
      });
    } else {
      // Fallback for other formats
      console.warn(`[MetadataStripper] Unknown format: ${format}, using default settings`);
    }
    
    // Strip ALL metadata - this is the critical step
    await pipeline
      .withMetadata({
        // Remove all metadata fields
        exif: {},              // Empty EXIF data
        icc: false,            // Remove ICC color profile
        iptc: false,           // Remove IPTC data
        xmp: false,            // Remove XMP data
        tiff: false,           // Remove TIFF tags
        // Keep only essential technical data
        density: 300,          // Standard print density
        orientation: metadata.orientation || 1  // Preserve orientation only
      })
      .toFile(cleanPath);
    
    console.log(`[MetadataStripper] Successfully stripped metadata from: ${path.basename(inputPath)}`);
    
    return cleanPath;
  } catch (error) {
    console.error(`[MetadataStripper] Error stripping metadata from ${inputPath}:`, error.message);
    throw new Error(`Failed to strip metadata: ${error.message}`);
  }
}

/**
 * Strip metadata from image buffer (for in-memory operations)
 * Useful when image is already loaded in memory
 * 
 * @param {Buffer} buffer - Image buffer
 * @returns {Promise<Buffer>} - Cleaned image buffer
 */
async function stripAIMetadataFromBuffer(buffer) {
  try {
    const image = sharp(buffer);
    const metadata = await image.metadata();
    
    let pipeline = sharp(buffer);
    
    // Apply format-specific settings
    if (metadata.format === 'png') {
      pipeline = pipeline.png({
        compressionLevel: 9,
        quality: 100,
        effort: 10
      });
    } else if (metadata.format === 'jpeg' || metadata.format === 'jpg') {
      pipeline = pipeline.jpeg({
        quality: 100,
        chromaSubsampling: '4:4:4',
        mozjpeg: true
      });
    } else if (metadata.format === 'webp') {
      pipeline = pipeline.webp({
        quality: 100,
        lossless: true
      });
    }
    
    // Strip all metadata
    const cleanedBuffer = await pipeline
      .withMetadata({
        exif: {},
        icc: false,
        iptc: false,
        xmp: false,
        tiff: false,
        density: 300,
        orientation: metadata.orientation || 1
      })
      .toBuffer();
    
    console.log(`[MetadataStripper] Successfully stripped metadata from buffer (${metadata.format})`);
    
    return cleanedBuffer;
  } catch (error) {
    console.error('[MetadataStripper] Error stripping metadata from buffer:', error.message);
    throw new Error(`Failed to strip metadata from buffer: ${error.message}`);
  }
}

/**
 * Randomize file timestamps to avoid temporal clustering
 * Makes files appear older and more natural
 * 
 * @param {string} filePath - Path to file
 * @param {number} maxDaysBack - Maximum days to randomize back (default: 365)
 * @returns {Promise<void>}
 */
async function randomizeFileTimestamp(filePath, maxDaysBack = 365) {
  try {
    // Generate random date within the past year
    const randomMs = Math.random() * maxDaysBack * 24 * 60 * 60 * 1000;
    const randomDate = new Date(Date.now() - randomMs);
    
    // Set both access time and modification time
    await fs.utimes(filePath, randomDate, randomDate);
    
    console.log(`[MetadataStripper] Randomized timestamp for: ${path.basename(filePath)} to ${randomDate.toISOString()}`);
  } catch (error) {
    console.error(`[MetadataStripper] Error randomizing timestamp for ${filePath}:`, error.message);
    // Non-critical error, don't throw
  }
}

/**
 * Complete metadata sanitization pipeline
 * Strips metadata AND randomizes timestamp
 * 
 * @param {string} inputPath - Path to original image
 * @param {string} outputPath - Path for cleaned image (optional)
 * @param {Object} options - Additional options
 * @param {boolean} options.randomizeTimestamp - Whether to randomize file timestamp (default: true)
 * @param {number} options.maxDaysBack - Max days to randomize back (default: 365)
 * @returns {Promise<string>} - Path to sanitized image
 */
async function sanitizeImage(inputPath, outputPath = null, options = {}) {
  const {
    randomizeTimestamp = true,
    maxDaysBack = 365
  } = options;
  
  // Strip metadata
  const cleanPath = await stripAIMetadata(inputPath, outputPath);
  
  // Randomize timestamp if enabled
  if (randomizeTimestamp) {
    await randomizeFileTimestamp(cleanPath, maxDaysBack);
  }
  
  return cleanPath;
}

/**
 * Verify that metadata has been removed from an image
 * Useful for testing and validation
 * 
 * @param {string} imagePath - Path to image to verify
 * @returns {Promise<Object>} - Verification result with details
 */
async function verifyMetadataRemoval(imagePath) {
  try {
    const image = sharp(imagePath);
    const metadata = await image.metadata();
    
    const result = {
      hasExif: !!metadata.exif,
      hasIcc: !!metadata.icc,
      hasIptc: !!metadata.iptc,
      hasXmp: !!metadata.xmp,
      format: metadata.format,
      width: metadata.width,
      height: metadata.height,
      clean: true
    };
    
    // Check if any metadata exists
    if (result.hasExif || result.hasIcc || result.hasIptc || result.hasXmp) {
      result.clean = false;
      console.warn(`[MetadataStripper] Metadata still present in: ${path.basename(imagePath)}`);
    } else {
      console.log(`[MetadataStripper] Verified clean: ${path.basename(imagePath)}`);
    }
    
    return result;
  } catch (error) {
    console.error(`[MetadataStripper] Error verifying ${imagePath}:`, error.message);
    throw error;
  }
}

module.exports = {
  stripAIMetadata,
  stripAIMetadataFromBuffer,
  randomizeFileTimestamp,
  sanitizeImage,
  verifyMetadataRemoval
};
