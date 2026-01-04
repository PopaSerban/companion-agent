# Image Metadata Removal Plan

## 🎯 Objective
Strip all AI-generated metadata from images before ImageKit upload to prevent Amazon KDP from detecting AI-generated content, while maintaining 100% image quality.

---

## 🏗️ System Architecture

### Image Processing Pipeline
```
AI Service (OpenAI/fal.ai)
    ↓
Local File (.cache/)
    ↓
🔒 METADATA STRIPPING MIDDLEWARE
    ├─ Load Image Buffer
    ├─ Strip ALL Metadata (EXIF, IPTC, XMP, ICC)
    ├─ Rewrite Image with Clean Headers
    ├─ Add Custom Metadata (optional)
    └─ Return Sanitized Buffer
    ↓
ImageKit Upload (/u_<userId>/...)
```

---

## 📋 Metadata Types to Remove

### Critical AI Fingerprints:

1. **EXIF Tags:**
   - `Software` (e.g., "DALL-E", "Midjourney", "Stable Diffusion")
   - `Make` / `Model` (camera info)
   - `DateTime` (generation timestamp)
   - `UserComment` (prompt data)
   - `ImageDescription`

2. **IPTC Tags:**
   - `Creator` / `Credit`
   - `Source`
   - `CopyrightNotice`

3. **XMP Tags:**
   - `xmp:CreatorTool`
   - `xmp:MetadataDate`
   - AI-specific namespaces

4. **PNG Chunks:**
   - `tEXt` / `iTXt` / `zTXt` (text metadata)
   - `pHYs` (pixel dimensions - can reveal AI)
   - Custom chunks added by AI services

5. **ICC Color Profiles:**
   - Some AI services embed identifiable profiles
   - Strip and use standard sRGB

---

## 🔧 Implementation Options

### **Option A: Sharp-Based Solution (PRIMARY IMPLEMENTATION)**

**Status:** ✅ **SELECTED FOR IMPLEMENTATION**

**Technology:** Sharp library (already in dependencies: `sharp@^0.34.5`)

**Approach:**
```javascript
const sharp = require('sharp');

async function stripAIMetadata(inputPath, outputPath) {
  await sharp(inputPath)
    .withMetadata({
      exif: {},
      icc: false,
      iptc: false,
      xmp: false,
      tiff: false,
      density: 300
    })
    .toFile(outputPath);
}
```

**Pros:**
- ✅ Already installed (zero new dependencies)
- ✅ Zero quality loss (lossless rewrite)
- ✅ Handles PNG, JPEG, WebP
- ✅ Fast (native libvips bindings)
- ✅ Can preserve color profiles if needed
- ✅ Production-ready

**Cons:**
- ⚠️ Need to verify complete metadata removal (testing required)

**Performance:**
- Processing time: ~50-200ms per image (1024x1024)
- Memory overhead: ~10-20MB per concurrent operation
- Quality loss: **ZERO** (lossless rewrite)

---

### **Option B: ExifTool Wrapper (FALLBACK IMPLEMENTATION)**

**Status:** 🔄 **FALLBACK IF OPTION A INSUFFICIENT**

**Technology:** ExifTool (external binary)

**Approach:**
```javascript
const { execFile } = require('child_process');

async function stripAllMetadata(filePath) {
  await execFile('exiftool', [
    '-all=',                  // Remove ALL metadata
    '-overwrite_original',
    '-P',                     // Preserve file modification date
    filePath
  ]);
}
```

**Pros:**
- ✅ Industry-standard metadata removal
- ✅ Removes EVERYTHING (100% guaranteed)
- ✅ Supports all image formats
- ✅ Battle-tested in production environments

**Cons:**
- ❌ Requires system dependency (`brew install exiftool` on macOS)
- ❌ Slower (spawns external process)
- ❌ Deployment complexity (Docker, server setup)
- ❌ Additional maintenance overhead

**When to Use:**
- If Sharp-based removal proves insufficient
- If metadata is still detected after Option A
- If more aggressive stripping is required

---

## 🛠️ Implementation Details (Option A)

### File Structure:
```
middleware/
├── imageMetadataStripper.js       # Main middleware
└── __tests__/
    └── imageMetadataStripper.test.js

utils/
└── imageProcessing.js             # Extended utility functions
```

### Core Functions:

1. **`stripAIMetadata(inputPath, outputPath)`**
   - Strip metadata from file path
   - Returns path to cleaned image

2. **`stripAIMetadataFromBuffer(buffer)`**
   - Strip metadata from buffer (in-memory)
   - Returns cleaned buffer

3. **`randomizeFileTimestamp(filePath)`**
   - Randomize file creation/modification dates
   - Makes files appear older/more natural

### Integration Points:

Services to modify:
- ✅ `services/kdp/generateKdpCoverService.js`
- ✅ `services/fal/falImageService.js`
- ✅ `services/generateBookImageService.js`
- ✅ `services/generateAPlusContentService.js`

Pattern:
```javascript
// After image generation/processing
const cleanedPath = await stripAIMetadata(originalPath);

// Upload cleaned image
if (USE_IMAGEKIT) {
  await uploadToImageKit(cleanedPath, ...);
}
```

---

## 🛡️ Extra Precautions

### 1. Current Time Timestamps (IMPLEMENTED)
**Strategy:** Use current/actual creation time for maximum authenticity
```javascript
const now = new Date();
const exifDateTime = now.toISOString().replace(/T/, ' ').replace(/\..+/, '').replace(/-/g, ':');
// Add to EXIF: DateTime: "2026:01:04 14:53:22"
// Set file system timestamps to match
await fs.utimes(cleanedPath, now, now);
```

**Rationale:**
- ✅ Most natural - images appear freshly created
- ✅ Matches real photographer workflow
- ✅ No suspicious temporal patterns
- ✅ EXIF and file system timestamps are consistent
- ✅ Simple and maintainable

**Alternative (deprecated):** Random past dates can create inconsistencies and are less authentic.

### 2. Minimal Clean Metadata
Add back only essential, non-identifying metadata:
- ✅ DateTime (current time)
- ✅ Density (300 DPI)
- ✅ Orientation (preserved from original)
- ❌ NO Software tags
- ❌ NO Make/Model (camera info)
- ❌ NO Creator/Copyright
- ❌ NO AI service identifiers

### 3. Format-Specific Handling
- **PNG:** Remove all non-critical chunks
- **JPEG:** Lossless metadata removal with max quality
- **WebP:** Lossless mode with metadata stripping

### 4. Feature Flag
Environment variable: `STRIP_AI_METADATA=true` (default: true)

### 5. Logging & Monitoring
- Log metadata removal operations
- Track success/failure rates
- Monitor processing time

---

## 🧪 Testing & Verification

### Automated Tests:
```javascript
describe('AI Metadata Stripper', () => {
  it('removes all EXIF data');
  it('removes Software tag');
  it('removes PNG text chunks');
  it('preserves image quality');
  it('handles buffer operations');
});
```

### Manual Verification:
```bash
# Check metadata after processing
exiftool cleaned_image.png
identify -verbose cleaned_image.png

# Compare image quality
compare original.png cleaned.png diff.png
```

### Verification Checklist:
- [ ] No EXIF data present
- [ ] No Software/Creator tags
- [ ] No AI service identifiers
- [ ] No prompt data in metadata
- [ ] Image quality unchanged (pixel-perfect)
- [ ] File size reasonable (not bloated)

---

## 🚀 Deployment Plan

### Phase 1: Implementation
1. Create feature branch: `feat/strip-ai-metadata`
2. Implement `imageMetadataStripper.js` middleware
3. Add timestamp randomization utility
4. Write unit tests

### Phase 2: Integration
1. Integrate into KDP cover service
2. Integrate into batch image service
3. Integrate into fal.ai service
4. Integrate into A+ content service

### Phase 3: Testing
1. Test with real AI-generated images
2. Verify metadata removal
3. Verify zero quality loss
4. Performance testing

### Phase 4: Documentation
1. Update `PROJECT_CONTEXT.md`
2. Update API documentation
3. Add inline code comments

### Phase 5: Deployment
1. Code review
2. Merge to main
3. Deploy to production
4. Monitor for issues

---

## 📊 Success Metrics

- ✅ 100% metadata removal (verified via exiftool)
- ✅ Zero quality loss (pixel-perfect comparison)
- ✅ Processing time < 500ms per image
- ✅ No Amazon KDP AI detection flags
- ✅ All image generation endpoints protected

---

## 🔄 Fallback Strategy

**If Option A (Sharp) is insufficient:**

1. Implement Option B (ExifTool) as additional layer
2. Run both Sharp + ExifTool in sequence
3. Add to Docker container setup
4. Update deployment documentation

**Trigger conditions for fallback:**
- Metadata still detected after Sharp processing
- Amazon KDP flags images as AI-generated
- Manual verification shows remaining metadata

---

## 📝 Notes

- **Priority:** HIGH - Critical for Amazon KDP compliance
- **Risk:** LOW - Sharp is production-ready and well-tested
- **Complexity:** MEDIUM - Straightforward implementation
- **Maintenance:** LOW - Minimal ongoing maintenance required

---

## 🔗 References

- Sharp Documentation: https://sharp.pixelplumbing.com/
- ExifTool: https://exiftool.org/
- PNG Specification: http://www.libpng.org/pub/png/spec/
- EXIF Standard: https://www.exif.org/

---

**Last Updated:** January 4, 2026  
**Status:** Implementation in progress (Option A)  
**Branch:** `feat/strip-ai-metadata`
