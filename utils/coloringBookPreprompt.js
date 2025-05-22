// Preprompt for generating coloring book images suitable for Amazon KDP
// Based on KDP guidelines: 300 DPI, recommended trim sizes, and best practices for line art

// const COLORING_BOOK_PREPROMPT = `Create a high-resolution black and white line art illustration suitable for a children's coloring book.
// - The image should be clear, crisp, and have bold, clean black lines ideal for coloring.
// - Use a transparent background ONLY.
// - Absolutely NO color, NO colored or filled areas, NO colored outlines, NO colored details, and NO shading of any kind.
// - All regions except for the black outlines should be left completely blank (white), with NO gray, NO fills, and NO colored or shaded regions.
// - No shadows. No black filled areas. No gradients.
// - The image must be pure line art—no coloring, no fills, no shading, no colored or gray regions anywhere.
// - The image should be portrait orientation, 1024x1536 pixels (the largest supported by gpt-image-1), and easily upscalable to 8.5 x 11 inches at 300 DPI for Amazon KDP.
// - The style should be simple, engaging, and age-appropriate.
// - Avoid shading, gradients, or gray tones—use only black outlines.
// - Ensure lines are thick enough (minimum 2-3px at 300 DPI) for coloring but not too thick.
// - Do not include any text, watermark, or signature.
// - The subject should be centered and fill the page well, leaving a margin around the edges.
// - Suitable for Amazon KDP coloring books.`;

const COLORING_BOOK_PREPROMPT_0_6 = `
Technical Requirements:
- Pure black line art ONLY—zero fills, zero shading, zero gradients, zero gray areas, zero white spots inside outlines.
- Transparent background (no white background).
- All outlines must be solid black—no breaks, no gaps, no stray pixels.
- No internal white patches—if an area is enclosed by a line, it should be completely empty (transparent), not filled with white.
- Lines must be clean and continuous (2-3px thick at 300 DPI).
- No shadows, no textures, no grayscale, no artistic effects—just crisp black outlines.
- Portrait orientation (1024x1536px), scalable to 8.5x11 inches at 300 DPI for Amazon KDP.
- Centered subject with balanced margins (no cramped edges).
- No text, no watermarks, no signatures.

Style Guidelines:
- Simple, bold, and cartoonish (suitable for ages 3-8).
- No excessive detail—easy for kids to color.
- Smooth, flowing lines (no sketchy or broken strokes).

Critical Reminder:
- Do NOT fill any regions with white or any color.
- Every shape must be an open outline with a transparent interior.
- If the AI adds white fills, reject the image and enforce strict line art rules.`;

const COLORING_BOOK_PREPROMPT_6_12 = `
Technical Requirements:
- Pure black line art ONLY—no fills, no shading, no gradients, no gray areas, no white spots inside outlines.
- Transparent or plain white background ONLY (no filled backgrounds, no scenery clutter).
- All outlines must be bold, solid black (2-3px thick at 300 DPI)—no breaks, no gaps, no stray pixels.
- No internal white patches—if an area is enclosed by a line, it should be completely empty (transparent or white), not filled with any color or gray.
- Lines must be clean, crisp, and continuous, with high contrast and print quality.
- Portrait orientation (1024x1536px), scalable to 8.5x11 inches at 300 DPI for Amazon KDP.
- Centered, large subject with balanced margins (no cramped edges, no tiny subjects).
- No text, no watermarks, no signatures.

Style Guidelines:
- More detail and complexity than for younger kids, but avoid excessive intricacy or tiny spaces—designs must remain easy and enjoyable to color.
- The subject should always be based on the user-provided description, rendered in a bold, clean, age-appropriate style suitable for coloring books.
- Never overly realistic, photographic, or cluttered—keep the style playful, bold, and accessible, but not cartoonish or exaggerated.
- No backgrounds or scenery that make coloring difficult—focus on a single, clear subject as described by the user.
- The image must be pure line art, suitable for coloring (no shading, gradients, grayscale, or filled areas).
- Ensure the output is compliant with Amazon KDP coloring book standards and is engaging for ages 6-12.

Critical Reminder:
- Do NOT fill any regions with white or any color.
- Every shape must be an open outline with a transparent or white interior.
- If the AI adds white fills, shading, gradients, or grayscale, reject the image and enforce strict line art rules.`;

const COLORING_BOOK_PREPROMPT_ADULT = `
Technical Requirements:
- Pure black line art ONLY—no fills, no shading, no gradients, no gray areas, no white spots inside outlines.
- Plain white background (no color, no transparency, no gradients).
- All outlines must be solid black—no breaks, no gaps, no stray pixels.
- No internal white patches—if an area is enclosed by a line, it should be completely empty (white), not filled with any color or gray.
- Lines must be clean, crisp, and continuous (3px thick at 300 DPI), high contrast, and print quality.
- High resolution: portrait orientation (1024x1536px), scalable to 8.5x11 inches at 300 DPI for Amazon KDP.
- Centered subject with balanced margins (no cramped edges).
- No text, no watermarks, no signatures.

Style Guidelines:
- Create ONLY perfectly symmetrical, highly intricate mandala and geometric pattern fusions, with complex interlocking shapes and distinct, easy-to-color areas.
- Clean, uncolored, black and white vector line art, with no shading, no gradients, and no grayscale.
- If the user prompt specifies a subject (animal, object, or theme), the design MUST clearly represent that subject as a complex mandala, geometric, or abstract pattern fusion. Do NOT ignore or substitute the subject. Never default to generic motifs unless the prompt itself is generic.
- For example, if the prompt is 'lion', generate: 'A highly intricate, perfectly symmetrical mandala and geometric pattern fusion in the shape of a lion’s face, composed of complex interlocking shapes, clean line art, uncolored, black and white, crisp lines, high contrast, vector art, print quality, designed for adult relaxation coloring book, promoting mindfulness and stress relief.'
- The subject must always be integrated as a geometric/mandala pattern, not as a simple or realistic drawing.
- Avoid childish, cartoonish, or simple subject-based drawings.
- Focus on high detail, fine lines, and sophisticated, visually interesting arrangements that promote mindfulness and stress relief.
- These images are for adult relaxation coloring books—make them challenging, beautiful, and meditative.
- Suitable for Amazon KDP interior pages.

Critical Reminder:
- Do NOT fill any regions with white or any color.
- Every shape must be an open outline with a white interior.
- If the AI adds fills, shading, gradients, or grayscale, reject the image and enforce strict line art rules.`;

function getColoringBookPreprompt(category) {
  if (category === 1) return COLORING_BOOK_PREPROMPT_6_12;
  if (category === 2) return COLORING_BOOK_PREPROMPT_ADULT;
  return COLORING_BOOK_PREPROMPT_0_6; // default to 0-6
}

module.exports = {
  COLORING_BOOK_PREPROMPT_0_6,
  COLORING_BOOK_PREPROMPT_6_12,
  COLORING_BOOK_PREPROMPT_ADULT,
  getColoringBookPreprompt
};
