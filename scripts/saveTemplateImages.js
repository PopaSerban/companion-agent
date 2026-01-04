const fs = require('fs/promises');
const path = require('path');

/**
 * Helper script to save template images from base64 data
 * This will be used to save the uploaded template images
 */

const templates = [
  { name: 'template_8.5x11.png', description: '8.5" × 11" Book Template' },
  { name: 'template_8x10.png', description: '8" × 10" Book Template' },
  { name: 'template_6x9.png', description: '6" × 9" Book Template' },
  { name: 'template_7x10.png', description: '7" × 10" Book Template' },
  { name: 'template_5x8.png', description: '5" × 8" Book Template' }
];

async function saveTemplateImage(base64Data, filename) {
  const outputDir = path.join(__dirname, '../assets/kdp-templates');
  const outputPath = path.join(outputDir, filename);
  
  // Remove data URI prefix if present
  const base64Image = base64Data.replace(/^data:image\/\w+;base64,/, '');
  const buffer = Buffer.from(base64Image, 'base64');
  
  await fs.writeFile(outputPath, buffer);
  console.log(`✓ Saved: ${filename}`);
}

async function listTemplates() {
  console.log('\nExpected template files:');
  templates.forEach((t, i) => {
    console.log(`${i + 1}. ${t.name} - ${t.description}`);
  });
  console.log('\nPlace these files in: assets/kdp-templates/\n');
}

// Run if called directly
if (require.main === module) {
  listTemplates();
}

module.exports = { saveTemplateImage, templates };
