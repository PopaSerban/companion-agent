import type { ColoringBook, Look } from '../book.ts';

const AUDIENCES: Record<ColoringBook['audience'], string> = {
  kids: 'children aged 4 to 8',
  teens: 'teenagers',
  adults: 'adults',
  seniors: 'older adults',
};

const LINES: Record<ColoringBook['detail'], string> = {
  simple: 'Bold black outlines of even, thick weight. A few large shapes that are easy to color.',
  medium: 'Clean black outlines of even, medium weight. Clear shapes with some smaller details around them.',
  detailed: 'Fine, crisp black outlines. Rich detail and patterns, with every area still large enough for a pencil tip.',
};

const LOOK_TEXT: Record<Look, string> = {
  storybook: 'Friendly storybook characters with large eyes, soft round faces and flowing hair, clothes or fur, drawn with smooth curved lines.',
  cute: 'Very simple, chubby figures with big heads, tiny smiling faces and rounded corners everywhere.',
  natural: 'True to life, with natural proportions and textures, like the outlines of a field guide illustration.',
  ornamental: 'Every large shape is filled with repeating decorative patterns of petals, dots, waves and scales.',
};

const WITH_MARGIN = 'The whole picture is visible, with a wide empty white margin on all four sides.';
const TO_THE_EDGE =
  'The scene is larger than the paper: ground, plants, walls and sky run on past it, and their lines simply stop where the paper ends. ' +
  'Faces, hands and other important things are well inside.';
/** An earlier text asked for plants "like" the picture, and the model copied its trees and flowers. */
const LIKE_REFERENCE =
  'The attached picture is a sample of the pen and the hand that drew this book. Take three things from it: the line weight, the amount of ' +
  'detail, and how eyes and faces are drawn. Everything else on this page is new and comes from the description below: the place, the ' +
  'background, the plants, the corners of the page, the viewpoint, and the pose and head position of every figure. ' +
  'The two pages show different places.';

/** What all drawings of a book share. */
export type DrawingStyle = Pick<ColoringBook, 'audience' | 'detail' | 'trim' | 'look'> & { bleed?: boolean };

/** Says what should be there. Models tend to draw the things that a prompt forbids. */
export function imagePrompt({ audience, detail, look, bleed }: DrawingStyle, scene: string, hasReference = false): string {
  return [
    `A printable coloring book page for ${AUDIENCES[audience]}.`,
    LINES[detail],
    ...(look ? [`Style: ${LOOK_TEXT[look]}`] : []),
    ...(hasReference ? [LIKE_REFERENCE] : []),
    'Every outline is closed and every shape is plain white inside, on a pure white background.',
    'Hair, fur, shadows and night skies are open white shapes, ready to be colored.',
    bleed ? TO_THE_EDGE : WITH_MARGIN,
    'Signs, books and clothes are blank and unlettered.',
    '',
    scene,
  ].join('\n');
}
