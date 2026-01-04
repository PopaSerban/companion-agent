const sharp = require('sharp');
const path = require('path');
const fs = require('fs/promises');

const templates = [
  {
    name: '8.5x11',
    input: 'template_8.5x11.jpeg',
    output: 'template_8.5x11_upscaled.png',
    width: 5256,
    height: 3413,
    description: '8.5" × 11" Book - 17.304" × 11.250" overall @ 300 DPI'
  },
  {
    name: '8x10',
    input: 'template_8x10.jpeg',
    output: 'template_8x10_upscaled.png',
    width: 4891,
    height: 3075,
    description: '8" × 10" Book - 16.304" × 10.250" overall @ 300 DPI'
  },
  {
    name: '6x9',
    input: 'template_6x9.jpeg',
    output: 'template_6x9_upscaled.png',
    width: 3691,
    height: 2775,
    description: '6" × 9" Book - 12.304" × 9.250" overall @ 300 DPI'
  },
  {
    name: '7x10',
    input: 'template_7x10.jpeg',
    output: 'template_7x10_upscaled.png',
    width: 4291,
    height: 3075,
    description: '7" × 10" Book - 14.304" × 10.250" overall @ 300 DPI'
  },
  {
    name: '5x8',
    input: 'template_5x8.jpeg',
    output: 'template_5x8_upscaled.png',
    width: 3091,
    height: 2475,
    description: '5" × 8" Book - 10.304" × 8.250" overall @ 300 DPI'
  }
];

async function upscaleTemplates() {
  const inputDir = path.join(__dirname, '../assets/kdp-templates');
  const outputDir = path.join(__dirname, '../assets/kdp-templates/upscaled');

  console.log('Starting KDP template upscaling...\n');

  for (const template of templates) {
    const inputPath = path.join(inputDir, template.input);
    const outputPath = path.join(outputDir, template.output);

    try {
      console.log(`Processing: ${template.name}`);
      console.log(`  Description: ${template.description}`);
      console.log(`  Target dimensions: ${template.width}px × ${template.height}px`);
      console.log(`  Input: ${template.input}`);

      await sharp(inputPath)
        .resize(template.width, template.height, {
          fit: 'fill',
          kernel: sharp.kernel.lanczos3
        })
        .withMetadata({
          density: 300
        })
        .png({
          compressionLevel: 9,
          quality: 100
        })
        .toFile(outputPath);

      const stats = await fs.stat(outputPath);
      const fileSizeMB = (stats.size / (1024 * 1024)).toFixed(2);
      
      console.log(`  ✓ Output: ${template.output} (${fileSizeMB} MB)`);
      console.log('');
    } catch (error) {
      console.error(`  ✗ Error processing ${template.name}:`, error.message);
      console.log('');
    }
  }

  console.log('Upscaling complete!');
}

upscaleTemplates().catch(console.error);
