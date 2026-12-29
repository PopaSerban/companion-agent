import type { ColoringSettings, PrintSettings, TitleText } from '../book.ts';
import { interiorPageSize, POINTS_PER_INCH, type Size } from '../kdp/rules.ts';
import type { PrintFile } from '../make-files.ts';
import { drawColoringInterior } from '../pdf/coloring.ts';
import { bookPageCount, coloringPageCount, hasBleed, pageMargins, printArea } from '../pdf/layout.ts';
import type { DrawingSource, LineArt } from '../pdf/line-art.ts';
import { checkDrawings, checkInterior } from '../preflight/check.ts';
import { readImages } from '../preflight/read-images.ts';
import { readPdf } from '../preflight/read-pdf.ts';
import { cleanDrawing } from './line-art.ts';

/** Reads the picture file of one drawing. Counts from 0. */
export type ReadDrawing = (index: number) => Promise<Uint8Array>;

/** Cleans the drawings, puts them in a book and checks the result against the KDP rules. */
export async function makeColoringInterior(
  settings: ColoringSettings, text: TitleText, readDrawing: ReadDrawing,
): Promise<PrintFile & { pageCount: number; firstDrawing: LineArt }> {
  const pageCount = coloringPageCount(settings.drawings);
  const area = toInches(printArea(pageMargins(settings.trim, pageCount)));
  const problems: string[][] = [];
  let firstDrawing: LineArt | undefined;
  const pdf = await drawColoringInterior(settings, text, async (index) => {
    const drawing = await cleanDrawing(await readDrawing(index), area);
    problems.push(drawing.problems);
    firstDrawing ??= drawing.art;
    return drawing;
  });
  const checks = [
    ...checkInterior(await readPdf(pdf), settings, text),
    ...checkDrawings(await readImages(pdf), { ...settings, bleed: false }, pageCount, problems),
  ];
  return { pdf, pageCount, checks, firstDrawing: firstDrawing! };
}

/** Prepares the drawings beside the puzzles: up to the page edge, or inside the margins. */
export function facingDrawings(settings: PrintSettings, readDrawing: ReadDrawing): DrawingSource {
  const fill = hasBleed(settings);
  const area = fill
    ? interiorPageSize(settings.trim, true)
    : toInches(printArea(pageMargins(settings.trim, bookPageCount(settings))));
  return async (index) => cleanDrawing(await readDrawing(index), area, { fill });
}

function toInches({ width, height }: Size): Size {
  return { width: width / POINTS_PER_INCH, height: height / POINTS_PER_INCH };
}
