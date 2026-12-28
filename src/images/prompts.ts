/** Who the book is for: 0 young children, 1 older children and teenagers, 2 adults. The web app sends these numbers. */
export type Audience = 0 | 1 | 2;

const READERS: Record<Audience, string> = { 0: 'children aged 4 to 8', 1: 'older children and teenagers', 2: 'adults' };

const LINES: Record<Audience, string> = {
  0: 'Bold black outlines of even, thick weight. A few large shapes that are easy to color.',
  1: 'Clean black outlines of even, medium weight. Clear shapes with some smaller details around them.',
  2: 'Fine, crisp black outlines. Rich detail and patterns, with every area still large enough for a pencil tip.',
};

const SCENES: Record<Audience, string> = {
  0: 'One friendly subject doing one simple thing, with little around it.',
  1: 'A lively subject in action, in a place with some detail, such as a dragon landing on a castle wall.',
  2: 'A calm subject filled with flowing or geometric patterns, such as an elephant covered in mandala ornaments.',
};

/** Same wording as in the book agent. It says what should be there, because models tend to draw what a prompt forbids. */
export const drawingPrompt = (audience: Audience, scene: string) => `A printable coloring book page for ${READERS[audience]}.
${LINES[audience]}
Every outline is closed and every shape is plain white inside, on a pure white background.
Hair, fur, shadows and night skies are open white shapes, ready to be colored.
The whole picture is visible, with a wide empty white margin on all four sides.
Signs, books and clothes are blank and unlettered.

${scene}`;

export const scenesPrompt = (audience: Audience, count: number) => `You plan coloring books for ${READERS[audience]}.

Write ${count} scenes for the theme you get, one for each page.
- ${SCENES[audience]}
- Every scene clearly belongs to the theme and differs from the others in subject, action or place.
- One or two sentences that say what can be seen. Leave out the drawing style, because it is added later.

Answer with JSON only, like {"scenes": ["...", "..."]}.`;
