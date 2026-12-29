import { z } from 'zod';

/** All under the Open Font License, which allows them in books that are sold. */
export const HEADING_FONTS = [
  { name: 'atkinson', label: 'Atkinson Hyperlegible' },
  { name: 'bangers', label: 'Bangers' },
  { name: 'bebas-neue', label: 'Bebas Neue' },
  { name: 'berkshire-swash', label: 'Berkshire Swash' },
  { name: 'fredoka', label: 'Fredoka' },
  { name: 'lilita-one', label: 'Lilita One' },
  { name: 'patrick-hand', label: 'Patrick Hand' },
  { name: 'playfair', label: 'Playfair Display' },
] as const;
export type HeadingFont = (typeof HEADING_FONTS)[number]['name'];
export type DisplayFont = Exclude<HeadingFont, 'atkinson'>;

export const LETTER_WEIGHTS = ['regular', 'bold'] as const;
export const LETTER_SIZES = ['normal', 'large'] as const;
export const SOLUTIONS_PER_PAGE = [1, 2, 4] as const;
const fontNames = HEADING_FONTS.map(({ name }) => name) as [HeadingFont, ...HeadingFont[]];

/**
 * How the pages look, the same object for every kind of book. A part that a kind has no use for
 * is ignored, so one saved style works for all books. A part that is left out takes its default.
 */
export const styleSchema = z.strictObject({
  headingFont: z.enum(fontNames).optional(),
  /** The most points for the heading above a puzzle. A long heading is printed smaller. */
  headingSize: z.int().min(14).max(40).optional(),
  /** For the letters or digits in a grid. */
  letterWeight: z.enum(LETTER_WEIGHTS).optional(),
  /** Large letters fill more of their cells, most of all without a line around a shape. For word and number searches. */
  letterSize: z.enum(LETTER_SIZES).optional(),
  /** The most points for the word list below a grid. */
  wordSize: z.int().min(10).max(22).optional(),
  /** The line around a word or number search. */
  outline: z.boolean().optional(),
  solutionsPerPage: z.literal(SOLUTIONS_PER_PAGE).optional(),
});
export type BookStyle = z.infer<typeof styleSchema>;

export const DEFAULT_STYLE = {
  headingFont: 'atkinson', headingSize: 24, letterWeight: 'bold', letterSize: 'normal', wordSize: 16, outline: true, solutionsPerPage: 4,
} as const satisfies Required<BookStyle>;

/** The style with every default filled in. */
export function styleOf({ style }: { style?: BookStyle | undefined }): Required<BookStyle> {
  return { ...DEFAULT_STYLE, ...style } as Required<BookStyle>;
}
