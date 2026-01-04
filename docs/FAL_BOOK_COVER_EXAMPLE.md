# Fal.ai Book Cover Generation - Usage Examples

## Endpoint

```
POST /api/generate-fal-book-cover
```

**Authentication**: Required (JWT Bearer token in Authorization header)

## Example 1: Basic JSON Request (No Reference Images)

### cURL Command

```bash
curl -X POST http://localhost:3000/api/generate-fal-book-cover \
  -H "Authorization: Bearer YOUR_JWT_TOKEN_HERE" \
  -H "Content-Type: application/json" \
  -d '{
    "niche": "Self-Help",
    "author": "Jane Smith",
    "title": "The Power Within",
    "subtitle": "Unlock Your True Potential",
    "coverDimension": "6x9",
    "coverDescription": "Modern minimalist design with warm gradient colors. Professional and inspiring aesthetic. Use clean sans-serif fonts.",
    "frontObjects": ["sunrise imagery", "mountain silhouette", "bold typography", "gold accent colors"],
    "backObjects": ["author bio section", "testimonial quotes", "QR code placeholder", "publisher logo"]
  }'
```

### JavaScript/Fetch

```javascript
const response = await fetch('http://localhost:3000/api/generate-fal-book-cover', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${yourJwtToken}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({
    niche: 'Self-Help',
    author: 'Jane Smith',
    title: 'The Power Within',
    subtitle: 'Unlock Your True Potential',
    coverDimension: '6x9',
    coverDescription: 'Modern minimalist design with warm gradient colors. Professional and inspiring aesthetic. Use clean sans-serif fonts.',
    frontObjects: ['sunrise imagery', 'mountain silhouette', 'bold typography', 'gold accent colors'],
    backObjects: ['author bio section', 'testimonial quotes', 'QR code placeholder', 'publisher logo']
  })
});

const result = await response.json();
console.log(result);
```

### Mock Payload (JSON)

```json
{
  "niche": "Self-Help",
  "author": "Jane Smith",
  "title": "The Power Within",
  "subtitle": "Unlock Your True Potential",
  "coverDimension": "6x9",
  "coverDescription": "Modern minimalist design with warm gradient colors. Professional and inspiring aesthetic. Use clean sans-serif fonts.",
  "frontObjects": ["sunrise imagery", "mountain silhouette", "bold typography", "gold accent colors"],
  "backObjects": ["author bio section", "testimonial quotes", "QR code placeholder", "publisher logo"],
  "folder": "self-help-series",
  "enableWebSearch": false
}
```

**Note:** `enableWebSearch` defaults to `true` (Amazon niche research and fal.ai web search enabled). Set to `false` to generate based only on your specifications and reference images.

---

## Example 2: With Reference Images (Multipart Form Data)

### cURL Command

```bash
curl -X POST http://localhost:3000/api/generate-fal-book-cover \
  -H "Authorization: Bearer YOUR_JWT_TOKEN_HERE" \
  -F "niche=Romance" \
  -F "author=Emily Rose" \
  -F "title=Love in Paris" \
  -F "subtitle=A Tale of Two Hearts" \
  -F "coverDimension=8x10" \
  -F "coverDescription=Romantic Parisian setting with Eiffel Tower at sunset. Soft pink and purple color palette. Elegant script fonts for title." \
  -F "frontObjects=Eiffel Tower,couple silhouette,romantic sunset,elegant typography" \
  -F "backObjects=author photo,book synopsis,5-star reviews,publisher info" \
  -F "folder=romance-collection" \
  -F "referenceImages=@/path/to/reference1.jpg" \
  -F "referenceImages=@/path/to/reference2.jpg" \
  -F "referenceImages=@/path/to/reference3.jpg"
```

### JavaScript/FormData

```javascript
const formData = new FormData();

// Required fields
formData.append('niche', 'Romance');
formData.append('author', 'Emily Rose');
formData.append('title', 'Love in Paris');

// Optional fields
formData.append('subtitle', 'A Tale of Two Hearts');
formData.append('coverDimension', '8x10');
formData.append('coverDescription', 'Romantic Parisian setting with Eiffel Tower at sunset. Soft pink and purple color palette. Elegant script fonts for title.');
formData.append('folder', 'romance-collection');

// Arrays can be sent as JSON strings or comma-separated
formData.append('frontObjects', JSON.stringify(['Eiffel Tower', 'couple silhouette', 'romantic sunset', 'elegant typography']));
formData.append('backObjects', JSON.stringify(['author photo', 'book synopsis', '5-star reviews', 'publisher info']));

// Add reference images from file input
const fileInput = document.querySelector('#referenceImages');
for (const file of fileInput.files) {
  formData.append('referenceImages', file);
}

const response = await fetch('http://localhost:3000/api/generate-fal-book-cover', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${yourJwtToken}`
  },
  body: formData
});

const result = await response.json();
console.log(result);
```

---

## Example 3: Thriller Book Cover

### Mock Payload

```json
{
  "niche": "Thriller",
  "author": "John Doe",
  "title": "The Last Witness",
  "subtitle": "A gripping psychological thriller",
  "coverDimension": "6x9",
  "coverDescription": "Dark, mysterious atmosphere with noir aesthetic. Use dramatic shadows and high contrast. City skyline at night. Moody color palette with deep blues and blacks.",
  "frontObjects": [
    "shadowy figure silhouette",
    "city skyline at night",
    "dramatic lighting",
    "bold sans-serif title",
    "crime scene tape element"
  ],
  "backObjects": [
    "gripping synopsis",
    "author credentials",
    "praise quotes from critics",
    "series information"
  ]
}
```

---

## Example 4: Children's Book Cover

### Mock Payload

```json
{
  "niche": "Children's Picture Books",
  "author": "Sarah Johnson",
  "title": "The Magical Forest Adventure",
  "coverDimension": "8.5x11",
  "coverDescription": "Bright, colorful, whimsical illustration style. Friendly forest animals. Rainbow colors. Playful hand-drawn typography. Suitable for ages 3-7.",
  "frontObjects": [
    "cute forest animals (rabbit, deer, fox)",
    "magical sparkles",
    "colorful trees",
    "playful title lettering",
    "rainbow elements"
  ],
  "backObjects": [
    "age recommendation",
    "short story description",
    "author photo",
    "other books in series"
  ],
  "folder": "childrens-books"
}
```

---

## Example 5: Business/Non-Fiction Book

### Mock Payload

```json
{
  "niche": "Business & Money",
  "author": "Michael Chen",
  "title": "The Startup Blueprint",
  "subtitle": "From Idea to IPO in 5 Years",
  "coverDimension": "7x10",
  "coverDescription": "Professional, corporate design. Use blue and white color scheme. Modern geometric patterns. Clean, authoritative typography. Tech-forward aesthetic.",
  "frontObjects": [
    "geometric pattern background",
    "upward arrow or growth chart",
    "professional sans-serif fonts",
    "blue and white color scheme",
    "minimalist design"
  ],
  "backObjects": [
    "author credentials and photo",
    "detailed book description",
    "endorsements from business leaders",
    "table of contents preview",
    "ISBN and publisher info"
  ]
}
```

---

## Available Cover Dimensions

| Value | Book Size | Use Case |
|-------|-----------|----------|
| `"5x8"` | 5" × 8" | Compact novels, pocket guides |
| `"6x9"` | 6" × 9" | **Most popular** - novels, non-fiction |
| `"7x10"` | 7" × 10" | Larger format books, premium editions |
| `"8x10"` | 8" × 10" | Workbooks, journals, photo books |
| `"8.5x11"` | 8.5" × 11" | Textbooks, manuals, activity books |

---

## Expected Response

### Success Response (200 OK)

```json
{
  "success": true,
  "title": "The Power Within",
  "author": "Jane Smith",
  "niche": "Self-Help",
  "coverDimension": "6x9",
  "creditsSpent": 5,
  "referenceImagesUsed": 0,
  "result": {
    "savedFilePaths": [
      "/Users/.../companion-agent/.cache/generated-images/cover-photos/fal_cover_The_Power_Within_6x9_1704369600000_1.png"
    ],
    "imageKitUrls": [
      "https://ik.imagekit.io/your_id/u_123/fal-book-covers/self-help-series/fal_cover_The_Power_Within_6x9_1704369600000_1.png"
    ],
    "coverPrompt": "Create a professional, print-ready book cover design for Amazon KDP.\nBook: \"The Power Within\" by Jane Smith\nSubtitle: \"Unlock Your True Potential\"\nNiche: Self-Help\nTemplate: 6\" × 9\" (3691x2775px @ 300 DPI)\n\nDesign Brief: Modern minimalist design with warm gradient colors...",
    "marketAnalysis": "Top-selling self-help books in this niche feature clean, minimalist designs with inspirational imagery...",
    "topBooks": [
      {
        "title": "Atomic Habits",
        "image": "https://m.media-amazon.com/images/..."
      }
    ],
    "templateUsed": "6\" × 9\"",
    "dimensions": {
      "width": 3691,
      "height": 2775,
      "dpi": 300
    },
    "falResult": {
      "description": "Professional book cover with modern minimalist design",
      "requestId": "fal-req-abc123xyz",
      "imageCount": 1
    }
  }
}
```

---

## Console Logs You'll See

When you make a request, the server will log detailed information:

```
[FAL BOOK COVER] Starting generation for: The Power Within by Jane Smith
[FAL BOOK COVER] Niche: Self-Help, Dimension: 6x9
[FAL BOOK COVER] ImageKit folder: /u_123/fal-book-covers/self-help-series
[FAL BOOK COVER] Researching Amazon for niche insights...
[FAL BOOK COVER] Found 10 books for niche analysis
[FAL BOOK COVER] Analyzing market trends...
[FAL BOOK COVER] Market analysis complete

[FAL BOOK COVER] ========================================
[FAL BOOK COVER] GENERATING COVER DESIGN PROMPT
[FAL BOOK COVER] ========================================
[FAL BOOK COVER] Book Info:
  - Title: "The Power Within"
  - Author: Jane Smith
  - Niche: Self-Help
  - Subtitle: "Unlock Your True Potential"
  - Template: 6" × 9" (3691x2775px)
[FAL BOOK COVER] Design Brief: Modern minimalist design with warm gradient colors...
[FAL BOOK COVER] Front Cover Objects: [ 'sunrise imagery', 'mountain silhouette', 'bold typography', 'gold accent colors' ]
[FAL BOOK COVER] Back Cover Objects: [ 'author bio section', 'testimonial quotes', 'QR code placeholder', 'publisher logo' ]
[FAL BOOK COVER] Market Analysis Included: YES
[FAL BOOK COVER] Analysis Preview: Top-selling self-help books in this niche feature clean, minimalist designs with inspirational imagery. Common color palettes include warm tones...
[FAL BOOK COVER] Reference Images: None provided

[FAL BOOK COVER] ========================================
[FAL BOOK COVER] FINAL PROMPT (Full):
[FAL BOOK COVER] ========================================
Create a professional, print-ready book cover design for Amazon KDP.
Book: "The Power Within" by Jane Smith
Subtitle: "Unlock Your True Potential"
Niche: Self-Help
Template: 6" × 9" (3691x2775px @ 300 DPI)

Design Brief: Modern minimalist design with warm gradient colors. Professional and inspiring aesthetic. Use clean sans-serif fonts.

FRONT COVER must include: sunrise imagery, mountain silhouette, bold typography, gold accent colors

BACK COVER must include: author bio section, testimonial quotes, QR code placeholder, publisher logo

Market Analysis:
Top-selling self-help books in this niche feature clean, minimalist designs with inspirational imagery...

DESIGN REQUIREMENTS:
- This is a WRAPAROUND cover: LEFT half = BACK cover, RIGHT half = FRONT cover
- Spine in center (0.054" / 1.37mm width) - keep minimal, just a subtle divider
- FRONT (right): Eye-catching title, author name, main imagery
- BACK (left): Reserve 2"x1.2" blank space in LOWER RIGHT corner for barcode
- Use the template's guide areas: white = safe zone, red = bleed area
- Professional typography, balanced composition
- Colors and style should match the "Self-Help" genre
- Maintain 300 DPI quality throughout
- CMYK color mode for print
- Ensure text is readable and properly sized
[FAL BOOK COVER] ========================================
[FAL BOOK COVER] Prompt Length: 1234 characters
[FAL BOOK COVER] ========================================

[FAL BOOK COVER] ========================================
[FAL BOOK COVER] CALLING FAL.AI NANO-BANANA-PRO/EDIT
[FAL BOOK COVER] ========================================
[FAL BOOK COVER] Configuration:
  - Model: fal-ai/nano-banana-pro/edit
  - Resolution: 4K (highest quality)
  - Output Format: PNG
  - Web Search: ENABLED
  - Image Count: 1 (1 template + 0 references)
[FAL BOOK COVER] ========================================
[FAL BOOK COVER] WEB SEARCH QUERY:
  Niche: "Self-Help"
  Expected Search: "Amazon Self-Help book covers"
  Purpose: Find reference images from top-selling books in this niche
[FAL BOOK COVER] ========================================

[fal.ai nano-banana] Queue position: 3
[fal.ai nano-banana] Queue position: 2
[fal.ai nano-banana] Queue position: 1

[FAL BOOK COVER] ========================================
[FAL BOOK COVER] GENERATION COMPLETE
[FAL BOOK COVER] ========================================
[FAL BOOK COVER] Result:
  - Images Generated: 1
  - Request ID: fal-req-abc123xyz
  - Description: Professional book cover with modern minimalist design
  - Image 1:
    URL: https://fal.media/files/...
    Size: 3691x2775px
    Format: image/png
    File Size: 8.45 MB
[FAL BOOK COVER] ========================================

[FAL BOOK COVER] Saved: fal_cover_The_Power_Within_6x9_1704369600000_1.png
[FAL BOOK COVER] Uploaded 1 images to ImageKit
[FAL BOOK COVER] Cleaned up local files
[FAL BOOK COVER] Persisted to database
```

---

## Understanding the Web Search

The endpoint enables **web search** in the fal.ai nano-banana-pro/edit model, which means:

1. **What Gets Searched**: The model automatically searches for `"Amazon {niche} book covers"` based on your niche
2. **Purpose**: Find visual references from top-selling books in your niche
3. **How It Helps**: The AI uses these real book covers to understand:
   - Popular color schemes in the niche
   - Typography trends
   - Layout patterns
   - Visual elements that work

4. **Combined with Our Scraping**: 
   - We scrape Amazon directly for market analysis
   - fal.ai's web search provides additional visual references
   - Both inform the final design

---

## Tips for Best Results

### 1. Be Specific with Cover Description
❌ Bad: "Nice cover"
✅ Good: "Modern minimalist design with warm gradient colors. Professional and inspiring aesthetic. Use clean sans-serif fonts."

### 2. List Concrete Objects
❌ Bad: "stuff on the cover"
✅ Good: `["sunrise imagery", "mountain silhouette", "bold typography", "gold accent colors"]`

### 3. Use Reference Images
Upload 2-5 reference images showing:
- Desired color palette
- Typography style you like
- Layout inspiration
- Overall mood/aesthetic

### 4. Choose the Right Dimension
- Most popular: **6×9** (versatile, standard)
- Premium feel: **7×10** or **8×10**
- Budget-friendly: **5×8**
- Workbooks/Textbooks: **8.5×11**

---

## Testing the Endpoint

### Quick Test (No Auth Required for Testing)

If you want to test without setting up authentication, temporarily comment out the auth check in the controller:

```javascript
// Temporarily disable for testing
// if (!req.user || !req.user.id) {
//   return res.status(401).json({ error: 'Unauthorized' });
// }
// const userId = req.user.id;
const userId = 'test_user_123'; // Hardcode for testing
```

Then run:

```bash
curl -X POST http://localhost:3000/api/generate-fal-book-cover \
  -H "Content-Type: application/json" \
  -d '{
    "niche": "Self-Help",
    "author": "Test Author",
    "title": "Test Book",
    "coverDimension": "6x9"
  }'
```

**Remember to re-enable authentication after testing!**
