const sharp = require('sharp');
const fs = require('fs').promises;
const path = require('path');

/**
 * Strip ALL AI-generated metadata from images to prevent detection
 * Then add clean, believable metadata with current timestamp
 * 
 * Removes:
 * - EXIF data (Software, Make, Model, DateTime, UserComment, etc.)
 * - IPTC data (Creator, Credit, Source, Copyright)
 * - XMP data (CreatorTool, MetadataDate, AI namespaces)
 * - PNG text chunks (tEXt, iTXt, zTXt)
 * - ICC color profiles (AI service identifiers)
 * 
 * Adds back:
 * - Current DateTime (natural, matches actual creation time)
 * - Standard density (300 DPI)
 * - Orientation (preserved from original)
 * 
 * @param {string} inputPath - Path to original image
 * @param {string} outputPath - Path for cleaned image (optional, defaults to overwrite)
 * @param {Object} options - Additional options
 * @param {Date} options.creationDate - Custom creation date (default: current time)
 * @returns {Promise<string>} - Path to cleaned image
 */
async function stripAIMetadata(inputPath, outputPath = null, options = {}) {
  const cleanPath = outputPath || inputPath;
  const { creationDate = new Date() } = options;
  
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
    
    // Format date for EXIF (YYYY:MM:DD HH:MM:SS)
    const exifDateTime = creationDate.toISOString()
      .replace(/T/, ' ')
      .replace(/\..+/, '')
      .replace(/-/g, ':');
    
    // Strip AI metadata and add clean, believable metadata
    await pipeline
      .withMetadata({
        // Add minimal, clean EXIF with current timestamp
        exif: {
          IFD0: {
            DateTime: exifDateTime,
            // No Software, Make, Model - keeps it generic
          }
        },
        icc: false,            // Remove ICC color profile
        iptc: false,           // Remove IPTC data
        xmp: false,            // Remove XMP data
        tiff: false,           // Remove TIFF tags
        density: 300,          // Standard print density
        orientation: metadata.orientation || 1  // Preserve orientation only
      })
      .toFile(cleanPath);
    
    console.log(`[MetadataStripper] Successfully stripped metadata from: ${path.basename(inputPath)}`);
    console.log(`[MetadataStripper] Added clean DateTime: ${exifDateTime}`);
    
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
 * @param {Object} options - Additional options
 * @param {Date} options.creationDate - Custom creation date (default: current time)
 * @returns {Promise<Buffer>} - Cleaned image buffer
 */
async function stripAIMetadataFromBuffer(buffer, options = {}) {
  const { creationDate = new Date() } = options;
  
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
    
    // Format date for EXIF (YYYY:MM:DD HH:MM:SS)
    const exifDateTime = creationDate.toISOString()
      .replace(/T/, ' ')
      .replace(/\..+/, '')
      .replace(/-/g, ':');
    
    // Strip AI metadata and add clean timestamp
    const cleanedBuffer = await pipeline
      .withMetadata({
        exif: {
          IFD0: {
            DateTime: exifDateTime,
          }
        },
        icc: false,
        iptc: false,
        xmp: false,
        tiff: false,
        density: 300,
        orientation: metadata.orientation || 1
      })
      .toBuffer();
    
    console.log(`[MetadataStripper] Successfully stripped metadata from buffer (${metadata.format})`);
    console.log(`[MetadataStripper] Added clean DateTime: ${exifDateTime}`);
    
    return cleanedBuffer;
  } catch (error) {
    console.error('[MetadataStripper] Error stripping metadata from buffer:', error.message);
    throw new Error(`Failed to strip metadata from buffer: ${error.message}`);
  }
}

/**
 * Set file system timestamps to match EXIF creation date
 * This ensures file timestamps are consistent with image metadata
 * 
 * @param {string} filePath - Path to file
 * @param {Date} date - Date to set (default: current time)
 * @returns {Promise<void>}
 */
async function setFileTimestamp(filePath, date = new Date()) {
  try {
    // Set both access time and modification time to match EXIF
    await fs.utimes(filePath, date, date);
    
    console.log(`[MetadataStripper] Set file timestamp for: ${path.basename(filePath)} to ${date.toISOString()}`);
  } catch (error) {
    console.error(`[MetadataStripper] Error setting timestamp for ${filePath}:`, error.message);
    // Non-critical error, don't throw
  }
}

/**
 * DEPRECATED: Use setFileTimestamp instead
 * Randomize file timestamps to avoid temporal clustering
 * 
 * @deprecated Use current time instead for authenticity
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
 * Strips AI metadata and adds clean metadata with consistent timestamps
 * 
 * @param {string} inputPath - Path to original image
 * @param {string} outputPath - Path for cleaned image (optional)
 * @param {Object} options - Additional options
 * @param {Date} options.creationDate - Creation date to use (default: current time)
 * @param {boolean} options.useCurrentTime - Use current time (default: true, recommended)
 * @param {boolean} options.randomizeTimestamp - DEPRECATED: Use random past date (not recommended)
 * @param {number} options.maxDaysBack - Max days to randomize back (default: 365, only if randomizeTimestamp=true)
 * @returns {Promise<string>} - Path to sanitized image
 */
async function sanitizeImage(inputPath, outputPath = null, options = {}) {
  const {
    creationDate = new Date(),
    useCurrentTime = true,
    randomizeTimestamp = false,
    maxDaysBack = 365
  } = options;
  
  // Determine which date to use
  let dateToUse = creationDate;
  
  if (randomizeTimestamp && !useCurrentTime) {
    // DEPRECATED: Random past date (kept for backward compatibility)
    const randomMs = Math.random() * maxDaysBack * 24 * 60 * 60 * 1000;
    dateToUse = new Date(Date.now() - randomMs);
    console.warn('[MetadataStripper] Using randomized timestamp (deprecated). Consider using current time instead.');
  }
  
  // Strip AI metadata and add clean metadata with chosen date
  const cleanPath = await stripAIMetadata(inputPath, outputPath, { creationDate: dateToUse });
  
  // Set file system timestamp to match EXIF
  await setFileTimestamp(cleanPath, dateToUse);
  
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
  setFileTimestamp,
  randomizeFileTimestamp, // Deprecated, kept for backward compatibility
  sanitizeImage,
  verifyMetadataRemoval
};
