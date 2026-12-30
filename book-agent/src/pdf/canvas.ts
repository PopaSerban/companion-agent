import { readBoldFont, readDisplayFont, readRegularFont } from '#fonts';
import * as fontkit from 'fontkit';
import { cmyk, degrees, PDFDocument, type Color, type PDFFont, type PDFPage } from '@cantoo/pdf-lib';
import { balanceLines } from '../balance.ts';
import { DEFAULT_STYLE, type BookStyle } from '../style.ts';
import { inches, MIN_LINE_POINTS, type Size } from '../kdp/rules.ts';

export type Fonts = {
  regular: PDFFont;
  bold: PDFFont;
  /** For the letters or digits in a grid. */
  letters: PDFFont;
  /** The heading font, or the bold one for a text with characters that the heading font lacks. */
  headingFor(text: string): PDFFont;
};
export type Box = { x: number; y: number; width: number; height: number };
type Point = { x: number; y: number };
type TextStyle = { font: PDFFont; size: number; color?: Color };

export const BLACK = cmyk(0, 0, 0, 1);
export const WHITE = cmyk(0, 0, 0, 0);
export const GRAY = cmyk(0, 0, 0, 0.4);
export const LIGHT_GRAY = cmyk(0, 0, 0, 0.18);

const LINE_HEIGHT = 1.3;
const SEPARATE_LETTERS = { kern: false, liga: false, clig: false, dlig: false, calt: false };

export async function createDocument(
  { headingFont, letterWeight }: Pick<Required<BookStyle>, 'headingFont' | 'letterWeight'> = DEFAULT_STYLE,
  { kerning = true } = {},
): Promise<{ document: PDFDocument; fonts: Fonts }> {
  const document = await PDFDocument.create({ updateMetadata: false });
  document.registerFontkit(fontkit);
  const embed = (bytes: Uint8Array) => document.embedFont(bytes, { subset: true, ...(!kerning && { features: SEPARATE_LETTERS }) });
  const regular = await embed(await readRegularFont());
  const bold = await embed(await readBoldFont());
  const display = headingFont === 'atkinson' ? bold : await embed(await readDisplayFont(headingFont));
  const inDisplay = new Set(display.getCharacterSet());
  const headingFor = (text: string) => ([...text].every((sign) => inDisplay.has(sign.codePointAt(0)!)) ? display : bold);
  return { document, fonts: { regular, bold, letters: letterWeight === 'bold' ? bold : regular, headingFor } };
}

export function addPage(document: PDFDocument, { width, height }: Size): PDFPage {
  return document.addPage([inches(width), inches(height)]);
}

/** Draws one line centered on x. `y` is the baseline. */
export function drawCentered(page: PDFPage, text: string, x: number, y: number, style: TextStyle): void {
  page.drawText(text, {
    x: x - style.font.widthOfTextAtSize(text, style.size) / 2,
    y,
    font: style.font,
    size: style.size,
    color: style.color ?? BLACK,
  });
}

/** Draws text that reads from top to bottom, as on a book spine. */
export function drawDownwards(page: PDFPage, text: string, x: number, top: number, style: TextStyle): void {
  page.drawText(text, {
    x,
    y: top,
    font: style.font,
    size: style.size,
    color: style.color ?? BLACK,
    rotate: degrees(-90),
  });
}

/** Draws an outline or a filled band with round ends around the line between two points. */
export function drawCapsule(
  page: PDFPage, from: Point, to: Point, radius: number, { color, borderColor = BLACK }: { color?: Color; borderColor?: Color } = {},
): void {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const side = { x: -Math.sin(angle) * radius, y: Math.cos(angle) * radius };
  // SVG paths count y downwards, so every y is negated.
  const at = (point: Point, sign: number) => `${point.x + side.x * sign} ${-(point.y + side.y * sign)}`;
  const arc = `A ${radius} ${radius} 0 0 1`;
  const path = `M ${at(from, 1)} L ${at(to, 1)} ${arc} ${at(to, -1)} L ${at(from, -1)} ${arc} ${at(from, 1)} Z`;
  page.drawSvgPath(path, { x: 0, y: 0, ...(color && { color }), borderColor, borderWidth: MIN_LINE_POINTS });
}

/** Draws wrapped, centered text down from the top of the box. Returns the y below the last line. */
export function drawParagraph(page: PDFPage, text: string, box: Box, style: TextStyle): number {
  const lines = wrapText(text, style.font, style.size, box.width);
  const lineHeight = style.size * LINE_HEIGHT;
  const bottom = box.y + box.height - lines.length * lineHeight;
  if (bottom < box.y) throw new Error(`Text does not fit its box: "${text.slice(0, 40)}…"`);
  lines.forEach((line, index) => {
    const baseline = box.y + box.height - style.size - index * lineHeight;
    drawCentered(page, line, box.x + box.width / 2, baseline, style);
  });
  return bottom;
}

export function paragraphHeight(text: string, width: number, { font, size }: TextStyle): number {
  return wrapText(text, font, size, width).length * size * LINE_HEIGHT;
}

/** Draws wrapped, centered text in the middle of the box. */
export function drawInMiddle(page: PDFPage, text: string, box: Box, style: TextStyle): void {
  const height = paragraphHeight(text, box.width, style);
  drawParagraph(page, text, { ...box, height: (box.height + height) / 2, y: box.y }, style);
}

/** The largest size, up to `max`, at which the wrapped text fits the box. */
export function fitTextSize(text: string, font: PDFFont, box: Box, max: number, min: number): number {
  for (let size = max; size >= min; size--) {
    const lines = wrapText(text, font, size, box.width);
    const fitsWidth = lines.every((line) => font.widthOfTextAtSize(line, size) <= box.width);
    if (fitsWidth && lines.length * size * LINE_HEIGHT <= box.height) return size;
  }
  throw new Error(`"${text}" does not fit, even at ${min} pt.`);
}

/** The largest size, up to `max`, at which the text fits on one line. */
export function fitLineSize(text: string, font: PDFFont, width: number, max: number, min: number): number {
  for (let size = max; size >= min; size--) {
    if (font.widthOfTextAtSize(text, size) <= width) return size;
  }
  throw new Error(`"${text}" does not fit, even at ${min} pt.`);
}

/** Breaks a heading into lines of about the same length. */
export function balanceText(text: string, font: PDFFont, size: number, width: number): string {
  const fits = (lines: string[], limit: number) => lines.every((line) => font.widthOfTextAtSize(line, size) <= limit);
  const lines = balanceLines(width, (limit) => {
    const wrapped = wrapText(text, font, size, limit);
    return fits(wrapped, limit) ? wrapped : undefined;
  });
  return lines?.join('\n') ?? text;
}

/** Keeps the line breaks that are in the text. */
export function wrapText(text: string, font: PDFFont, size: number, width: number): string[] {
  return text.split(/\r?\n/).flatMap((line) => wrapLine(line.trim(), font, size, width));
}

function wrapLine(text: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(/\s+/)) {
    const current = lines.at(-1);
    const extended = current === undefined ? word : `${current} ${word}`;
    if (current !== undefined && font.widthOfTextAtSize(extended, size) <= width) {
      lines[lines.length - 1] = extended;
    } else {
      lines.push(word);
    }
  }
  return lines;
}
