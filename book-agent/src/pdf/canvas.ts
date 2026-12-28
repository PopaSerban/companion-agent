import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import * as fontkit from 'fontkit';
import { cmyk, degrees, PDFDocument, type Color, type PDFFont, type PDFPage } from '@cantoo/pdf-lib';
import { MIN_LINE_POINTS, POINTS_PER_INCH, type Size } from '../kdp/rules.ts';

export type Fonts = { regular: PDFFont; bold: PDFFont };
export type Box = { x: number; y: number; width: number; height: number };
type Point = { x: number; y: number };
type TextStyle = { font: PDFFont; size: number; color?: Color };

export const BLACK = cmyk(0, 0, 0, 1);
export const WHITE = cmyk(0, 0, 0, 0);
export const GRAY = cmyk(0, 0, 0, 0.4);

const FONT_PACKAGE = '@expo-google-fonts/atkinson-hyperlegible';
const LINE_HEIGHT = 1.3;
const require = createRequire(import.meta.url);

export async function createDocument(): Promise<{ document: PDFDocument; fonts: Fonts }> {
  const document = await PDFDocument.create({ updateMetadata: false });
  document.registerFontkit(fontkit);
  const embed = async (file: string) =>
    document.embedFont(await readFile(require.resolve(`${FONT_PACKAGE}/${file}`)), { subset: true });
  return {
    document,
    fonts: {
      regular: await embed('400Regular/AtkinsonHyperlegible_400Regular.ttf'),
      bold: await embed('700Bold/AtkinsonHyperlegible_700Bold.ttf'),
    },
  };
}

export function addPage(document: PDFDocument, { width, height }: Size): PDFPage {
  return document.addPage([inches(width), inches(height)]);
}

export function inches(value: number): number {
  return value * POINTS_PER_INCH;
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

/** Draws an outline with round ends around the line between two points. */
export function drawCapsule(page: PDFPage, from: Point, to: Point, radius: number): void {
  const angle = Math.atan2(to.y - from.y, to.x - from.x);
  const side = { x: -Math.sin(angle) * radius, y: Math.cos(angle) * radius };
  // SVG paths count y downwards, so every y is negated.
  const at = (point: Point, sign: number) => `${point.x + side.x * sign} ${-(point.y + side.y * sign)}`;
  const arc = `A ${radius} ${radius} 0 0 1`;
  const path = `M ${at(from, 1)} L ${at(to, 1)} ${arc} ${at(to, -1)} L ${at(from, -1)} ${arc} ${at(from, 1)} Z`;
  page.drawSvgPath(path, { x: 0, y: 0, borderColor: BLACK, borderWidth: MIN_LINE_POINTS });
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

/** The largest size, up to `max`, at which the wrapped text fits the box. */
export function fitTextSize(text: string, font: PDFFont, box: Box, max: number, min: number): number {
  for (let size = max; size >= min; size--) {
    const lines = wrapText(text, font, size, box.width);
    const fitsWidth = lines.every((line) => font.widthOfTextAtSize(line, size) <= box.width);
    if (fitsWidth && lines.length * size * LINE_HEIGHT <= box.height) return size;
  }
  throw new Error(`"${text}" does not fit, even at ${min} pt.`);
}

function wrapText(text: string, font: PDFFont, size: number, width: number): string[] {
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
