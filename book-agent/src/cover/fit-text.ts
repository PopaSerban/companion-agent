import type { Rectangle, Size } from '../kdp/rules.ts';
import { balanceLines } from '../balance.ts';
import type { MeasureText, TextMark } from './marks.ts';

const LINE = 1.15;
/** From the top of a line to its baseline, in font sizes. */
const BASELINE = 0.92;

export type FittedText<Font extends string> = { lines: string[]; font: Font; size: number; height: number };

export const cleanText = (text = '') => text.normalize('NFC').replace(/\s+/g, ' ').trim();

/** The largest size that fits the box, or undefined when even the smallest does not. Keeps line breaks and balances the others. */
export function fitText<Font extends string>(
  text: string, font: Font, box: Size, [min, max]: readonly [number, number], measure: MeasureText<Font>,
): FittedText<Font> | undefined {
  for (let size = max; size >= min; size--) {
    const lines = text.split(/\r?\n/).map((line) =>
      balanceLines(box.width, (width) => wrap(line, width, (part) => measure(part, font, size))));
    if (lines.includes(undefined)) continue;
    const all = lines.flatMap((line) => line!);
    const height = all.length * size * LINE;
    if (height <= box.height) return { lines: all, font, size, height };
  }
  return undefined;
}

/** Undefined when one word alone is too wide. */
function wrap(text: string, width: number, widthOf: (text: string) => number): string[] | undefined {
  const lines: string[] = [];
  for (const word of cleanText(text).split(' ')) {
    if (widthOf(word) > width) return undefined;
    const joined = lines.length > 0 ? `${lines.at(-1)} ${word}` : word;
    if (lines.length > 0 && widthOf(joined) <= width) lines[lines.length - 1] = joined;
    else lines.push(word);
  }
  return lines;
}

/** Centered lines, down from `top`. */
export function placeText<Font extends string>(
  { lines, font, size }: FittedText<Font>, { x, width }: Pick<Rectangle, 'x' | 'width'>, top: number, fill: string, measure: MeasureText<Font>,
): TextMark<Font>[] {
  return lines.flatMap((text, row) => (text === '' ? [] : [{
    kind: 'text' as const, text, x: x + (width - measure(text, font, size)) / 2, y: top + row * size * LINE + size * BASELINE, size, font, fill,
  }]));
}
