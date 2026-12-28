import type { ColoringSettings, TitleText } from '../book.ts';
import { POINTS_PER_INCH, type Size } from '../kdp/rules.ts';
import type { PrintFile } from '../make-files.ts';
import { drawColoringInterior } from '../pdf/coloring.ts';
import { coloringPageCount, pageMargins, printArea } from '../pdf/layout.ts';
import type { LineArt } from '../pdf/line-art.ts';
import { checkDrawings, checkInterior } from '../preflight/check.ts';
import { readImages } from '../preflight/read-images.ts';
import { readPdf } from '../preflight/read-pdf.ts';
import { cleanDrawing } from './line-art.ts';

/** Cleans the drawings, puts them in a book and checks the result against the KDP rules. */
export async function makeColoringInterior(
  settings: ColoringSettings, text: TitleText, files: readonly Uint8Array[],
): Promise<PrintFile & { pageCount: number; firstDrawing: LineArt }> {
  const pageCount = coloringPageCount(files.length);
  const area = toInches(printArea(pageMargins(settings.trim, pageCount)));
  const drawings = [];
  // One at a time: a cleaned drawing is small, but a drawing being cleaned takes a lot of memory.
  for (const file of files) drawings.push(await cleanDrawing(file, area));

  const pdf = await drawColoringInterior(settings, text, drawings.map(({ art }) => art));
  const checks = [
    ...checkInterior(await readPdf(pdf), settings, text),
    ...checkDrawings(await readImages(pdf), settings, pageCount, drawings.map(({ problems }) => problems)),
  ];
  return { pdf, pageCount, checks, firstDrawing: drawings[0]!.art };
}

function toInches({ width, height }: Size): Size {
  return { width: width / POINTS_PER_INCH, height: height / POINTS_PER_INCH };
}
