import type { BookSize } from './bookSizes.ts';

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

/** One look for a whole set of drawings. */
const STYLES = {
  storybook: 'Friendly storybook characters with large eyes, soft round faces and flowing hair, clothes or fur, drawn with smooth curved lines.',
  cute: 'Very simple, chubby figures with big heads, tiny smiling faces and rounded corners everywhere.',
  natural: 'True to life, with natural proportions and textures, like the outlines of a field guide illustration.',
  ornamental: 'Every large shape is filled with repeating decorative patterns of petals, dots, waves and scales.',
} as const;
export type Style = keyof typeof STYLES;
export const STYLE_NAMES = Object.keys(STYLES) as [Style, ...Style[]];

type Look = { style?: Style | undefined; hasReference?: boolean; fills?: BookSize | undefined };

const WITH_MARGIN = 'The whole picture is visible, with a wide empty white margin on all four sides.';
const TO_THE_EDGE =
  'The scene is larger than the paper: ground, plants, walls and sky run on past it, and their lines simply stop where the paper ends. Faces, hands and other important things are well inside.';

const lookOf = ({ style, hasReference }: Look) => [
  ...(style ? [`Style: ${STYLES[style]}`] : []),
  ...(hasReference
    ? ['The attached picture is another page of the same book. Match only how it is drawn: line weight, amount of detail, and the way faces, figures and plants look. This page has its own composition, with another pose, another direction of the face and another background, as described below.']
    : []),
].map((line) => `\n${line}`).join('');

/** Same wording as in the book agent. It says what should be there, because models tend to draw what a prompt forbids. */
export const drawingPrompt = (audience: Audience, scene: string, look: Look = {}) => `A printable coloring book page for ${READERS[audience]}.
${LINES[audience]}${lookOf(look)}
Every outline is closed and every shape is plain white inside, on a pure white background.
Hair, fur, shadows and night skies are open white shapes, ready to be colored.
${look.fills ? TO_THE_EDGE : WITH_MARGIN}
Signs, books and clothes are blank and unlettered.

${scene}`;

export const scenesPrompt = (audience: Audience, count: number) => `You plan coloring books for ${READERS[audience]}.

Write ${count} scenes for the theme you get, one for each page.
- ${SCENES[audience]}
- Every scene clearly belongs to the theme and differs from the others in subject, action or place.
- One or two sentences that say what can be seen. Leave out the drawing style, because it is added later.`;

export const themedScenesPrompt = (audience: Audience) => `You plan the drawings of a puzzle book for ${READERS[audience]}. Each puzzle has a coloring page beside it.

You get the theme of the book and a numbered list of puzzles, each with its title and its words. Write one scene for every number.
- ${SCENES[audience]}
- The scene shows what the title of its puzzle means, and two to four things from its words that can be drawn.
- If the theme of the book names a main figure, such as a princess or a pirate, that figure is in about half of the scenes. The other scenes show animals, places and things of the same world.
- Each scene says how its subject is seen: from the side, from behind, from above, from the front, close up or small in a wide place. Scenes next to each other differ in this.
- Nothing in the scene carries writing. A market is shown by its stalls, a library by its shelves.
- Every scene differs from the others in subject, action or place.
- An artist draws each scene alone and sees none of the others, so each one is complete in itself.
- Characters, brands and places that belong to a company become ordinary ones, such as a snowman or a mermaid.
- One or two sentences that say what can be seen. Leave out the drawing style, because it is added later.`;
