import { PDFDict, PDFDocument, PDFName, PDFNumber, PDFStream } from '@cantoo/pdf-lib';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { POINTS_PER_INCH, type Size } from '../kdp/rules.ts';

/** Positions in inches from the bottom left corner, font size in points. */
export type PlacedText = { text: string; left: number; right: number; bottom: number; top: number; fontSize: number };
export type PdfPage = Size & { texts: PlacedText[] };
export type PdfFile = { pages: PdfPage[]; bytes: number; unembeddedFonts: string[]; hasMetadata: boolean; hasTransparency: boolean };

/** Rough height above and depth below the baseline, as a share of the font size. */
const ASCENT = 0.75;
const DESCENT = 0.25;

/**
 * Reads a finished PDF with a different library than the one that wrote it,
 * so that a writing mistake is not repeated while checking.
 */
export async function readPdf(bytes: Uint8Array): Promise<PdfFile> {
  // The reader takes ownership of its buffer, so it gets a copy.
  const task = getDocument({ data: bytes.slice(), verbosity: 0 });
  const document = await task.promise;
  const pages: PdfPage[] = [];
  for (let number = 1; number <= document.numPages; number++) {
    const page = await document.getPage(number);
    const [left = 0, bottom = 0, right = 0, top = 0] = page.view;
    const { items } = await page.getTextContent();
    pages.push({
      width: (right - left) / POINTS_PER_INCH,
      height: (top - bottom) / POINTS_PER_INCH,
      texts: items.flatMap((item) => ('str' in item && item.str.trim() ? [placeText(item)] : [])),
    });
  }
  await task.destroy();
  return { pages, bytes: bytes.length, ...(await readStructure(bytes)) };
}

function placeText({ str, transform, width }: { str: string; transform: number[]; width: number }): PlacedText {
  const [a = 0, b = 0, , , x = 0, y = 0] = transform;
  const fontSize = Math.hypot(a, b);
  const along = { x: a / fontSize, y: b / fontSize };
  const up = { x: -along.y, y: along.x };
  const corners = [0, width].flatMap((distance) =>
    [-DESCENT * fontSize, ASCENT * fontSize].map((height) => ({
      x: (x + along.x * distance + up.x * height) / POINTS_PER_INCH,
      y: (y + along.y * distance + up.y * height) / POINTS_PER_INCH,
    })),
  );
  return {
    text: str,
    fontSize,
    left: Math.min(...corners.map((corner) => corner.x)),
    right: Math.max(...corners.map((corner) => corner.x)),
    bottom: Math.min(...corners.map((corner) => corner.y)),
    top: Math.max(...corners.map((corner) => corner.y)),
  };
}

async function readStructure(bytes: Uint8Array): Promise<Omit<PdfFile, 'pages' | 'bytes'>> {
  const { context, catalog } = await PDFDocument.load(bytes, { updateMetadata: false });
  const dictionaries = context.enumerateIndirectObjects().flatMap(([, object]) => {
    if (object instanceof PDFDict) return [object];
    return object instanceof PDFStream ? [object.dict] : [];
  });
  const unembeddedFonts = dictionaries
    .filter((dictionary) => isType(dictionary, 'FontDescriptor'))
    .filter((dictionary) => !['FontFile', 'FontFile2', 'FontFile3'].some((key) => dictionary.has(PDFName.of(key))))
    .map((dictionary) => String(dictionary.get(PDFName.of('FontName'))));
  // The standard PDF fonts have no descriptor at all and are never embedded.
  const standardFonts = dictionaries
    .filter((dictionary) => isType(dictionary, 'Font') && dictionary.get(PDFName.of('Subtype')) !== PDFName.of('Type0'))
    .filter((dictionary) => !dictionary.has(PDFName.of('FontDescriptor')))
    .map((dictionary) => String(dictionary.get(PDFName.of('BaseFont'))));
  return {
    unembeddedFonts: [...unembeddedFonts, ...standardFonts],
    hasMetadata: catalog.has(PDFName.of('Metadata')) || context.trailerInfo.Info !== undefined,
    hasTransparency: dictionaries.some(isTransparent),
  };
}

function isType(dictionary: PDFDict, type: string): boolean {
  return dictionary.get(PDFName.of('Type')) === PDFName.of(type);
}

/** Soft masks on images, and see-through strokes (CA) or fills (ca). */
function isTransparent(dictionary: PDFDict): boolean {
  const softMask = dictionary.get(PDFName.of('SMask'));
  const isSeeThrough = ['CA', 'ca'].some((key) => {
    const opacity = dictionary.get(PDFName.of(key));
    return opacity instanceof PDFNumber && opacity.asNumber() < 1;
  });
  return isSeeThrough || (softMask !== undefined && softMask !== PDFName.of('None'));
}
