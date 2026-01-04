# Fal.ai Book Cover Generation API

## Overview

This endpoint generates professional, print-ready book covers using fal.ai's nano-banana-pro/edit model. It combines Amazon niche research, AI-powered market analysis, and precise template-based design to create covers that meet KDP publishing standards.

## Endpoint

```
POST /api/generate-fal-book-cover
```

**Authentication**: Required (JWT Bearer token)

**Credits Required**: 5 credits per generation (4K resolution)

## Features

- ✅ **300 DPI Print Quality**: Uses upscaled templates at exact KDP dimensions
- ✅ **Amazon Niche Research**: Automatically scrapes and analyzes top-selling books
- ✅ **Web Search Enabled**: Leverages fal.ai's web search for reference imagery
- ✅ **Multiple Book Sizes**: Supports 5 standard KDP paperback dimensions
- ✅ **Reference Images**: Upload up to 5 reference images for style guidance
- ✅ **Smart Object Placement**: Specify front and back cover elements separately
- ✅ **ImageKit Integration**: Automatic upload and CDN delivery
- ✅ **MongoDB Persistence**: Tracks all generations for user history

## Request Parameters

### Required Parameters

| Parameter | Type | Description |
|-----------|------|-------------|
| `niche` | string | Book niche/genre (e.g., "Self-Help", "Romance", "Thriller") |
| `author` | string | Author name to display on cover |
| `title` | string | Book title to display on cover |

### Optional Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `subtitle` | string | - | Optional subtitle or tagline |
| `coverDescription` | string | - | Detailed design brief for the cover |
| `frontObjects` | array/string | `[]` | Objects/elements to include on front cover |
| `backObjects` | array/string | `[]` | Objects/elements to include on back cover |
| `coverDimension` | string | `"6x9"` | Template size (see dimensions below) |
| `folder` | string | - | Optional ImageKit subfolder name |
| `referenceImages` | file[] | - | Up to 5 reference images (multipart/form-data) |

### Cover Dimensions

| Value | Book Size | Overall Dimensions | Resolution @ 300 DPI |
|-------|-----------|-------------------|---------------------|
| `"8.5x11"` | 8.5" × 11" | 17.304" × 11.250" | 5256 × 3413 px |
| `"8x10"` | 8" × 10" | 16.304" × 10.250" | 4891 × 3075 px |
| `"6x9"` | 6" × 9" | 12.304" × 9.250" | 3691 × 2775 px |
| `"7x10"` | 7" × 10" | 14.304" × 10.250" | 4291 × 3075 px |
| `"5x8"` | 5" × 8" | 10.304" × 8.250" | 3091 × 2475 px |

All dimensions include bleed area and spine width (0.054" / 1.37mm).

## Request Examples

### Basic Request (JSON)

```bash
curl -X POST https://your-api.com/api/generate-fal-book-cover \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "niche": "Self-Help",
    "author": "Jane Smith",
    "title": "The Power Within",
    "subtitle": "Unlock Your True Potential",
    "coverDimension": "6x9",
    "coverDescription": "Modern, minimalist design with warm colors. Professional and inspiring.",
    "frontObjects": ["sunrise", "mountain silhouette", "bold typography"],
    "backObjects": ["author bio", "testimonials", "QR code"]
  }'
```

### With Reference Images (Multipart)

```bash
curl -X POST https://your-api.com/api/generate-fal-book-cover \
  -H "Authorization: Bearer YOUR_JWT_TOKEN" \
  -F "niche=Romance" \
  -F "author=Emily Rose" \
  -F "title=Love in Paris" \
  -F "coverDimension=8x10" \
  -F "frontObjects=Eiffel Tower,couple silhouette,romantic sunset" \
  -F "backObjects=author photo,book synopsis,review quotes" \
  -F "referenceImages=@reference1.jpg" \
  -F "referenceImages=@reference2.jpg" \
  -F "folder=romance-series"
```

### JavaScript Example

```javascript
const formData = new FormData();
formData.append('niche', 'Thriller');
formData.append('author', 'John Doe');
formData.append('title', 'The Last Witness');
formData.append('subtitle', 'A gripping psychological thriller');
formData.append('coverDimension', '6x9');
formData.append('coverDescription', 'Dark, mysterious atmosphere with noir aesthetic');
formData.append('frontObjects', JSON.stringify(['shadowy figure', 'city skyline', 'dramatic lighting']));
formData.append('backObjects', JSON.stringify(['synopsis', 'author credentials']));

// Add reference images
const fileInput = document.querySelector('input[type="file"]');
for (const file of fileInput.files) {
  formData.append('referenceImages', file);
}

const response = await fetch('/api/generate-fal-book-cover', {
  method: 'POST',
  headers: {
    'Authorization': `Bearer ${token}`
  },
  body: formData
});

const result = await response.json();
console.log(result);
```

## Response Format

### Success Response (200 OK)

```json
{
  "success": true,
  "title": "The Power Within",
  "author": "Jane Smith",
  "niche": "Self-Help",
  "coverDimension": "6x9",
  "creditsSpent": 5,
  "referenceImagesUsed": 2,
  "result": {
    "savedFilePaths": [
      "/path/to/fal_cover_The_Power_Within_6x9_1704369600000_1.png"
    ],
    "imageKitUrls": [
      "https://ik.imagekit.io/your_id/u_123/fal-book-covers/cover_1.png"
    ],
    "coverPrompt": "Create a professional, print-ready book cover...",
    "marketAnalysis": "Top-selling self-help books in this niche feature...",
    "topBooks": [
      {
        "title": "Atomic Habits",
        "image": "https://..."
      }
    ],
    "templateUsed": "6\" × 9\"",
    "dimensions": {
      "width": 3691,
      "height": 2775,
      "dpi": 300
    },
    "falResult": {
      "description": "Professional book cover with modern design",
      "requestId": "fal-req-abc123",
      "imageCount": 1
    }
  }
}
```

### Error Responses

#### 400 Bad Request - Missing Required Field
```json
{
  "error": "title is required and must be a string"
}
```

#### 400 Bad Request - Invalid Cover Dimension
```json
{
  "error": "Invalid coverDimension: 10x12",
  "validOptions": ["8.5x11", "8x10", "6x9", "7x10", "5x8"]
}
```

#### 401 Unauthorized
```json
{
  "error": "Unauthorized"
}
```

#### 402 Payment Required - Insufficient Credits
```json
{
  "error": "Insufficient credits",
  "required": 5
}
```

#### 500 Internal Server Error
```json
{
  "error": "Image generation failed",
  "message": "fal.ai nano-banana edit failed: timeout"
}
```

## How It Works

### 1. Amazon Niche Research
- Scrapes top-selling books in the specified niche
- Analyzes cover designs, typography, and visual trends
- Identifies successful patterns and market gaps

### 2. AI Market Analysis
- Uses GPT to analyze scraped book covers
- Generates insights on colors, styles, and positioning
- Provides recommendations for standing out

### 3. Prompt Engineering
- Combines user specifications with market insights
- Structures prompt for optimal nano-banana-pro/edit results
- Includes technical requirements (DPI, CMYK, bleed areas)

### 4. Template-Based Generation
- Loads the appropriate upscaled template (300 DPI)
- Sends template + reference images to fal.ai
- Enables web search for Amazon reference imagery

### 5. Post-Processing
- Downloads generated cover from fal.ai
- Saves locally with descriptive filename
- Uploads to ImageKit CDN (if enabled)
- Persists metadata to MongoDB

## Design Guidelines

The AI follows these KDP-compliant guidelines:

### Cover Layout
- **LEFT HALF**: Back cover
- **CENTER**: Spine (0.054" / 1.37mm width)
- **RIGHT HALF**: Front cover

### Safe Zones
- **White Area**: Safe zone for text and important elements
- **Red Area**: Bleed area - background must extend here
- **Barcode Area**: 2" × 1.2" reserved in lower right of back cover

### Technical Specs
- **Resolution**: 300 DPI (dots per inch)
- **Color Mode**: CMYK recommended for printing
- **Format**: PNG output (can be converted to PDF/JPG)
- **Quality**: Print-ready, no upscaling needed

## Best Practices

### 1. Provide Clear Descriptions
```json
{
  "coverDescription": "Modern minimalist design with a gradient sunset background. Use sans-serif fonts for title. Professional and calming aesthetic."
}
```

### 2. Be Specific with Objects
```json
{
  "frontObjects": ["large bold title", "author name in elegant script", "abstract geometric pattern", "gold accent colors"],
  "backObjects": ["3-paragraph synopsis", "author headshot photo", "5-star review quote", "publisher logo"]
}
```

### 3. Use Reference Images
Upload 2-5 reference images showing:
- Desired color palette
- Typography style
- Layout inspiration
- Mood/atmosphere

### 4. Choose Appropriate Dimensions
- **5×8**: Compact, budget-friendly
- **6×9**: Most popular, versatile
- **7×10**: Larger format, premium feel
- **8×10**: Workbooks, journals
- **8.5×11**: Textbooks, manuals

## ImageKit Integration

When `USE_IMAGEKIT=true`:

### Folder Structure
```
/u_{userId}/fal-book-covers/{folder}/
```

### Tags Applied
- `fal-book-cover`
- `{coverDimension}` (e.g., `6x9`)
- `{niche-slug}` (e.g., `self-help`)

### CDN URLs
Images are served via ImageKit CDN with:
- Automatic optimization
- Responsive transformations
- Global edge caching

## Database Persistence

Each generation is stored in MongoDB:

```javascript
{
  userId: "user_123",
  folderName: "romance-series",
  folderPath: "fal-book-covers/romance-series",
  descriptions: [
    "Title: Love in Paris",
    "Author: Emily Rose",
    "Niche: Romance",
    "Dimension: 8x10",
    "Romantic Parisian setting with Eiffel Tower"
  ],
  imageUrls: ["https://ik.imagekit.io/..."],
  generationType: "fal-book-cover",
  createdAt: "2026-01-04T11:30:00.000Z",
  updatedAt: "2026-01-04T11:30:00.000Z"
}
```

## Rate Limits

- **API Rate Limit**: 100 requests per 15 minutes (global)
- **File Upload Limit**: 5 reference images, 10MB each
- **Credits**: 5 credits per generation

## Troubleshooting

### Amazon Scraping Issues
If Amazon blocks the scraper:
```json
{
  "scrapeWarning": "Amazon bot detection triggered. Proceeding with user-provided data only."
}
```
The endpoint continues without market analysis.

### Template Not Found
Ensure templates are upscaled:
```bash
node scripts/upscaleKdpTemplates.js
```

### ImageKit Upload Failures
Check environment variables:
```bash
IMAGEKIT_PUBLIC_KEY=...
IMAGEKIT_PRIVATE_KEY=...
IMAGEKIT_URL_ENDPOINT=...
USE_IMAGEKIT=true
```

## Related Endpoints

- `POST /api/generate-kdp-cover` - Original OpenAI-based cover generator
- `POST /api/nano-banana-edit` - Generic nano-banana image editing
- `GET /api/storage/folders` - List user's ImageKit folders

## Changelog

### v1.0.0 (2026-01-04)
- Initial release
- Support for 5 KDP book dimensions
- Amazon niche research integration
- Reference image upload support
- ImageKit CDN integration
- MongoDB persistence
