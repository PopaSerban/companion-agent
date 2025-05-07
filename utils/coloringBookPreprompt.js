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

const COLORING_BOOK_PREPROMPT = `
Technical Requirements:
- Pure black line art ONLY—zero fills, zero shading, zero gradients, zero gray areas, zero white spots inside outlines.
- Transparent background (no white background).
- All outlines must be solid black—no breaks, no gaps, no stray pixels.
- No internal white patches—if an area is enclosed by a line, it should b e completely empty (transparent), not filled with white.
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

module.exports = { COLORING_BOOK_PREPROMPT };
