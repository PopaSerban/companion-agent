import type { Rectangle } from '../kdp/rules.ts';

/**
 * What a cover looks like, from back to front. A screen and a PDF file that draw the same marks cannot differ.
 * In points, from the top left corner of the sheet, with y downwards. Colors are "#rrggbb".
 */
export type Mark<Font extends string = string> = Shape<Font> & {
  /** Backgrounds that cross the folds belong to the whole sheet. */
  on: 'sheet' | 'back' | 'spine' | 'front';
};
export type Shape<Font extends string = string> = BoxMark | PathMark | TextMark<Font> | PictureMark;

export type BoxMark = Rectangle & Paint & { kind: 'box' };
/** `path` is SVG path data in sheet coordinates, filled with the nonzero rule. */
export type PathMark = Paint & { kind: 'path'; path: string };
/** One line, from the left end of its baseline. Set without kerning and joined letters. */
export type TextMark<Font extends string = string> = {
  kind: 'text'; text: string; x: number; y: number; size: number; font: Font; fill: string;
  /** Degrees clockwise around (x, y). 90 is for the spine. */
  angle?: number;
};
/** Fills its box; what sticks out is cut off. The caller knows the picture by its name. */
export type PictureMark = Rectangle & {
  kind: 'picture'; name: string;
  /** Degrees clockwise around the middle of the box. */
  angle?: number;
};

type Paint = { fill?: string; stroke?: string; lineWidth?: number };

/** The width in points, letter by letter without kerning. */
export type MeasureText<Font extends string = string> = (text: string, font: Font, size: number) => number;
