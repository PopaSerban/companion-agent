import type { ColoringBook } from '../book.ts';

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

/** Says what should be there. Models tend to draw the things that a prompt forbids. */
export function imagePrompt({ audience, detail }: Pick<ColoringBook, 'audience' | 'detail'>, scene: string): string {
  return [
    `A printable coloring book page for ${AUDIENCES[audience]}.`,
    LINES[detail],
    'Every outline is closed and every shape is plain white inside, on a pure white background.',
    'Hair, fur, shadows and night skies are open white shapes, ready to be colored.',
    'The whole picture is visible, with a wide empty white margin on all four sides.',
    'Signs, books and clothes are blank and unlettered.',
    '',
    scene,
  ].join('\n');
}
