/** Who the book is for. The web app sends these numbers. */
export type Audience = 0 | 1 | 2;

const SMALL_CHILDREN = `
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

const OLDER_CHILDREN = `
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

const ADULTS = `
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

const DRAWING_RULES: Record<Audience, string> = { 0: SMALL_CHILDREN, 1: OLDER_CHILDREN, 2: ADULTS };

const IDEA_RULES: Record<Audience, string> = {
  0: `IMPORTANT: These are for young children (ages 0-6). Generate simple, bold, and cartoonish subjects with easy-to-color shapes. Avoid excessive detail.`,
  1: `IMPORTANT: These are for older kids and teens (ages 12-24). Generate engaging, detailed designs with clean lines and moderate complexity. The style should be appealing to this age group, which can include:

1. Stylized characters and scenes (anime, comic, or semi-realistic)
2. Dynamic action poses and expressive characters
3. Detailed backgrounds and environments
4. Themed collections (fantasy, sci-fi, nature, animals, etc.)

Each description should specify: clean line art, balanced detail, and clear outlines. The complexity should be engaging but not overwhelming, with attention to age-appropriate content.

Examples:
- "A fierce dragon in mid-flight, with intricate scales and flowing mane, dynamic action pose, clean line art, detailed but not overly complex"
- "A futuristic cityscape with flying vehicles and neon lights, detailed buildings, clean perspective, engaging for teens"`,
  2: `IMPORTANT: These are for adult relaxation coloring books. Generate detailed, intricate designs that can include:
1. Stylized interpretations of the requested subject with decorative patterns and textures
2. Complex mandala or geometric designs if no specific subject is mentioned
3. Creative fusions where the subject is integrated with patterns (e.g., an elephant filled with intricate tribal patterns)

Each description should specify: clean, crisp, black and white vector line art, high contrast, print quality, and uncolored designs. Focus on promoting mindfulness and stress relief through detailed, engaging artwork.

Examples:
- For "elephant": "A majestic elephant with a highly detailed pattern of tribal designs and geometric shapes within its body, clean line art, uncolored, black and white, crisp lines, high contrast, vector art, print quality, designed for adult relaxation coloring book."
- For "forest": "A dense forest scene where trees form natural patterns and leaves create flowing, repetitive designs, clean line art, uncolored, black and white, crisp lines, high contrast, vector art, print quality, promoting mindfulness and stress relief."`,
};

export const drawingPrompt = (audience: Audience, idea: string) => `${DRAWING_RULES[audience]}\n${idea}`;

export const ideasPrompt = (audience: Audience, count: number) => `You are a creative assistant for coloring books.

Given a theme, write ${count} descriptions of coloring book pages.

${IDEA_RULES[audience]}

Guidelines:
- Each description is notably different from the others and has 5 to 300 characters.
- Each description suits the age group.
- Answer with JSON only, like {"descriptions": ["...", "..."]}.`;
