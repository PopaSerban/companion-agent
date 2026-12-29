import type { PaperName, Size, TrimName } from '../kdp/rules.ts';
import type { Shape } from '../puzzles/shapes.ts';
import type { Cell } from '../puzzles/word-search.ts';
import type { Mark } from './marks.ts';

export const COVER_TEMPLATES = [
  { name: 'banner', label: 'Banner', about: 'The title on a ribbon, a puzzle or picture below' },
  { name: 'card', label: 'Card', about: 'Title and puzzle together on one large card' },
  { name: 'frame', label: 'Frame', about: 'A patterned border around a calm middle' },
] as const;
export type CoverTemplate = (typeof COVER_TEMPLATES)[number]['name'];

export const COVER_MOTIFS = [
  { name: 'hearts', label: 'Hearts' },
  { name: 'stars', label: 'Stars' },
  { name: 'flowers', label: 'Flowers' },
  { name: 'dots', label: 'Dots' },
  { name: 'diamonds', label: 'Diamonds' },
  { name: 'stripes', label: 'Stripes' },
] as const;
export type CoverMotif = (typeof COVER_MOTIFS)[number]['name'];

export type CoverColors = {
  background: string;
  /** The motifs on the background. */
  pattern: string;
  /** Banner, badges and spine. */
  accent: string;
  /** The words that are found in the puzzle. Used in turn. */
  words: readonly string[];
};

/** A 5 x 8 cover needs only the size. The engine makes no pages for it. */
export type CoverSize = TrimName | '5x8';

/** A picture that the caller has. The layout only needs its name and size. */
export type CoverPicture = Size & { name: string };
/** "100" and "Puzzles", for example. */
export type CoverBadge = { count: string; label: string };
/** A finished word search. Rows have a space where the shape has no letter. */
export type CoverPuzzle = { rows: readonly string[]; shape?: Shape | undefined; found: readonly { start: Cell; end: Cell }[] };

/** Everything but the book itself is optional. A part that is missing leaves its room to the others. */
export type CoverContent<Font extends string = string> = {
  trim: CoverSize;
  paper: PaperName;
  pages: number;
  fonts: { title: Font; text: Font };
  title?: string | undefined;
  /** The picture shows the title already, so it is only set on the spine. */
  titleInPicture?: boolean | undefined;
  subtitle?: string | undefined;
  author?: string | undefined;
  backText?: string | undefined;
  colors?: Partial<CoverColors> | undefined;
  motif?: CoverMotif | undefined;
  /** The first three are shown on the front and the back. */
  badges?: readonly CoverBadge[] | undefined;
  /** On the front. With both, the picture fills the front and the puzzle lies on it. */
  puzzle?: CoverPuzzle | undefined;
  picture?: CoverPicture | undefined;
  /** A whole page of the book, framed on the front, for books without a word search. */
  frontPage?: CoverPicture | undefined;
  /** Pages from inside the book, for the back. The first three are shown. */
  insidePages?: readonly CoverPicture[] | undefined;
};

export type CoverPart = 'title' | 'subtitle' | 'author' | 'backText' | 'badges' | 'puzzle' | 'insidePages';
export type CoverLayout<Font extends string = string> = {
  sheet: Size;
  /** Only backgrounds lie on the area where KDP prints its barcode. */
  marks: Mark<Font>[];
  /** Parts that do not fit even at their smallest size, so they are missing. */
  leftOut: CoverPart[];
};
