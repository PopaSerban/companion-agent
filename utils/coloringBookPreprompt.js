// Preprompt for generating coloring book images suitable for Amazon KDP
// Based on KDP guidelines: 300 DPI, recommended trim sizes, and best practices for line art

const COLORING_BOOK_PREPROMPT = `Create a high-resolution black and white line art illustration suitable for a children's coloring book.
- The image should be clear, crisp, and have bold, clean lines ideal for coloring.
- Use a transparent or white background.
- No shadows. no black filled areas.
- No gradients.
- No color.
- The image should be portrait orientation, 1024x1536 pixels (the largest supported by gpt-image-1), and easily upscalable to 8.5 x 11 inches at 300 DPI for Amazon KDP.
- The style should be simple, engaging, and age-appropriate.
- Avoid shading, gradients, or gray tones—use only black outlines.
- Ensure lines are thick enough (minimum 2-3px at 300 DPI) for coloring but not too thick.
- Do not include any text, watermark, or signature.
- The subject should be centered and fill the page well, leaving a margin around the edges.
- Suitable for Amazon KDP coloring books.`;

module.exports = { COLORING_BOOK_PREPROMPT };
