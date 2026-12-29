import { z } from 'zod';
import type { TitleText } from '../book.ts';
import {
  BLEED, coverGuides, coverSize, interiorPageSize, isPlaceholderAuthor, MIN_FONT_POINTS, MIN_IMAGE_DPI, minInsideMargin, minOutsideMargin,
  pageLimits, type PaperName, type Rectangle, type Size, type TrimName,
} from '../kdp/rules.ts';
import type { PlacedImage } from './read-images.ts';
import type { PdfFile, PlacedText } from './read-pdf.ts';

/** One KDP rule and what was measured. A failed check says what to do, and where if it concerns pages. */
export const checkSchema = z.strictObject({
  name: z.string(),
  passed: z.boolean(),
  detail: z.string(),
  pages: z.array(z.int()).optional(),
  fix: z.string().optional(),
});
export type Check = z.infer<typeof checkSchema>;
type Paperback = { trim: TrimName; paper: PaperName };
type SignedPaperback = Paperback & { author: string; bleed?: boolean };
export type InteriorFormat = Paperback & { bleed: boolean };
type Area = { left: number; right: number; bottom: number; top: number };

/** About a tenth of a point, to absorb rounding in the PDF. */
const TOLERANCE = 0.0015;
const MAX_FILE_BYTES = 650 * 1024 * 1024;

export function checkInterior(file: PdfFile, settings: SignedPaperback, plan: TitleText): Check[] {
  return [
    ...checkPageLayout(file, { bleed: false, ...settings }),
    checkTitle(file.pages[0]?.texts ?? [], plan),
    checkAuthor(file.pages[0]?.texts ?? [], settings.author),
    ...commonChecks(file),
  ];
}

/** The rules that hold for the inside of every paperback, whoever drew it. */
export function checkAnyInterior(file: PdfFile, images: readonly PlacedImage[], format: InteriorFormat): Check[] {
  return [
    ...checkPageLayout(file, format),
    checkPlaces(images, format, file.pages.length),
    ...(images.length > 0 ? [checkResolution('Picture resolution', images)] : []),
    ...commonChecks(file),
  ];
}

function checkPlaces(images: readonly PlacedImage[], format: InteriorFormat, pageCount: number): Check {
  const page = interiorPageSize(format.trim, format.bleed);
  const isTooLong = pageCount > pageLimits(format.trim, format.paper).max;
  const misplaced = pagesOf(images.filter((image) =>
    format.bleed
      ? stopsInBleed(image, page)
      : !isTooLong && !isInside(image, areaInsideMargins(format, pageCount, image.pageNumber)),
  ));
  return format.bleed
    ? checkPages('Picture edges', misplaced, 'no picture stops between the cut and the page edge', 'Move these pictures to the page edge or inside the cut.')
    : checkPages('Picture margins', misplaced, 'all pictures are inside the margins', 'Move these pictures inward, or use bleed.');
}

function checkPageLayout(file: PdfFile, format: InteriorFormat): Check[] {
  const pageCount = file.pages.length;
  const { min, max } = pageLimits(format.trim, format.paper);
  const size = interiorPageSize(format.trim, format.bleed);
  const hasAllowedCount = pageCount >= min && pageCount <= max;
  const wrongSize = pagesWhere(file, (page) => !isSameSize(page, size));
  // The spine margin depends on the page count, so a book that is too long has no margins to check.
  const outsideMargins = pageCount > max ? [] : pagesWhere(file, (page, number) => {
    const area = areaInsideMargins(format, pageCount, number);
    return page.texts.some((text) => !isInside(text, area));
  });
  return [
    check(
      'Page count',
      hasAllowedCount,
      `${pageCount} pages; KDP accepts ${min} to ${max} for this size and paper`,
      pageCount < min ? 'Add pages.' : 'Remove pages.',
    ),
    checkPages('Page size', wrongSize, `all pages are ${size.width} × ${size.height} in`, 'Build the book again after changing its trim size.'),
    checkPages('Margins', outsideMargins, 'all text is inside the margins', 'Move the text on these pages inward.'),
  ];
}

/** The rules for pictures. `problems` holds what cleaning found in each drawing, in book order. */
export function checkDrawings(
  images: readonly PlacedImage[], format: InteriorFormat, pageCount: number, problems: readonly (readonly string[])[],
): Check[] {
  const flawed = problems.flatMap((found, index) => (found.length > 0 ? [`drawing ${index + 1}: ${found.join(', ')}`] : []));
  return [
    check('Number of drawings', images.length === problems.length, `${images.length} of ${problems.length} are printed`, 'Build the book again.'),
    checkPlaces(images, format, pageCount),
    checkResolution('Drawing resolution', images),
    check(
      'Clean drawings',
      flawed.length === 0,
      flawed.length === 0 ? 'no cut edges, shading or large black areas' : flawed.join('; '),
      'Delete these files from the drawings folder and build again, or repair them.',
    ),
  ];
}

export function checkCover(
  file: PdfFile, images: readonly PlacedImage[], settings: SignedPaperback, plan: TitleText, interiorPages: number,
): Check[] {
  const expected = coverSize(settings.trim, interiorPages, settings.paper);
  const page = file.pages[0] ?? { width: 0, height: 0, texts: [] };
  const { safe, barcode } = coverGuides(settings.trim, interiorPages, settings.paper);
  const areas = [safe.back, safe.front, ...(safe.spine ? [safe.spine] : [])].map((area) => fromBottom(area, expected.height));
  const misplaced = page.texts.filter((text) => !areas.some((area) => isInside(text, area)));
  const onBarcode = page.texts.filter((text) => overlaps(text, fromBottom(barcode, expected.height)));

  return [
    check(
      'Cover size',
      file.pages.length === 1 && isSameSize(page, expected),
      `${page.width.toFixed(3)} × ${page.height.toFixed(3)} in; ` +
        `${interiorPages} pages need ${expected.width.toFixed(3)} × ${expected.height.toFixed(3)} in`,
      'Build the cover again from the final page count.',
    ),
    checkTexts('Safe area', misplaced, 'all text keeps clear of the edges and the spine folds', 'Move or shorten this text.'),
    checkTexts('Barcode area', onBarcode, 'left clear', 'Shorten the back cover text.'),
    checkTitle(page.texts, plan),
    checkAuthor(page.texts, settings.author),
    ...(images.length > 0 ? [checkResolution('Cover picture', images)] : []),
    ...commonChecks(file),
  ];
}

export function missingParts(parts: readonly string[]): Check {
  return check('Cover parts', false, `no room for: ${parts.join(', ')}`, 'Shorten the texts, or choose another cover template.');
}

function checkResolution(name: string, images: readonly PlacedImage[]): Check {
  const lowest = Math.floor(Math.min(...images.map(({ dpi }) => dpi)));
  const blurred = images.filter(({ dpi }) => Math.floor(dpi) < MIN_IMAGE_DPI);
  const result = check(name, blurred.length === 0, `${lowest} dots per inch; KDP asks for ${MIN_IMAGE_DPI}`, 'Use larger pictures.');
  return blurred.length === 0 ? result : { ...result, pages: pagesOf(blurred) };
}

function pagesOf(images: readonly PlacedImage[]): number[] {
  return [...new Set(images.map(({ pageNumber }) => pageNumber))];
}

/** The cut is not exact, so a picture that ends just past it may show a white line at the edge of the paper. */
function stopsInBleed({ pageNumber, left, right, bottom, top }: PlacedImage, page: Size): boolean {
  const isRightHandPage = pageNumber % 2 === 1;
  const gaps = [bottom, page.height - top, isRightHandPage ? page.width - right : left];
  return gaps.some((gap) => gap > TOLERANCE && gap < BLEED - TOLERANCE);
}

/** Guides count from the top of the sheet, PDF files from the bottom. */
function fromBottom({ x, y, width, height }: Rectangle, sheetHeight: number): Area {
  return { left: x, right: x + width, bottom: sheetHeight - y - height, top: sheetHeight - y };
}

function commonChecks(file: PdfFile): Check[] {
  const sizes = file.pages.flatMap((page) => page.texts.map(({ fontSize }) => fontSize));
  const smallest = sizes.reduce((least, size) => Math.min(least, size), Infinity);
  const fonts = file.unembeddedFonts;
  return [
    check(
      'Text size',
      smallest >= MIN_FONT_POINTS,
      sizes.length === 0 ? 'no text' : `smallest text is ${smallest.toFixed(1)} pt; KDP needs ${MIN_FONT_POINTS} pt`,
      'Use fewer words or a larger page.',
    ),
    check(
      'Embedded fonts',
      fonts.length === 0,
      fonts.length === 0 ? 'all fonts are embedded' : `missing: ${fonts.join(', ')}`,
      'Embed these fonts.',
    ),
    check('No transparency', !file.hasTransparency, file.hasTransparency ? 'found' : 'none found', 'Flatten images onto white.'),
    check('No metadata', !file.hasMetadata, file.hasMetadata ? 'found' : 'none found', 'Save the PDF without document details.'),
    check(
      'File size',
      file.bytes <= MAX_FILE_BYTES,
      `${(file.bytes / 1024 / 1024).toFixed(1)} MB; the limit is 650 MB`,
      'Use smaller images.',
    ),
  ];
}

function checkTitle(texts: readonly PlacedText[], { title }: TitleText): Check {
  const passed = isPrinted(title, texts);
  return check('Title', passed, passed ? `reads "${title}"` : `"${title}" was not found`, 'Print the title exactly as planned.');
}

function checkAuthor(texts: readonly PlacedText[], author: string): Check {
  if (isPlaceholderAuthor(author)) return checkAuthorName(author);
  const passed = isPrinted(author, texts);
  return check('Author', passed, passed ? `reads "${author}"` : `"${author}" was not found`, 'Build the book again.');
}

export function checkAuthorName(author: string): Check {
  return check('Author', !isPlaceholderAuthor(author), `"${author}"`, 'This is a placeholder. Use your own author name.');
}

/** Long lines wrap, so they are joined and compared without spaces. */
function isPrinted(wanted: string, texts: readonly PlacedText[]): boolean {
  return texts.map(({ text }) => text).join('').replace(/\s/g, '').includes(wanted.replace(/\s/g, ''));
}

function checkPages(name: string, badPages: number[], success: string, fix: string): Check {
  if (badPages.length === 0) return check(name, true, success, fix);
  return { ...check(name, false, `problem on pages ${badPages.join(', ')}`, fix), pages: badPages };
}

function checkTexts(name: string, badTexts: readonly PlacedText[], success: string, fix: string): Check {
  const found = badTexts.map(({ text }) => `"${text}"`).join(', ');
  return check(name, badTexts.length === 0, badTexts.length === 0 ? success : `misplaced: ${found}`, fix);
}

function check(name: string, passed: boolean, detail: string, fix: string): Check {
  return passed ? { name, passed, detail } : { name, passed, detail, fix };
}

function pagesWhere(file: PdfFile, isBad: (page: PdfFile['pages'][number], number: number) => boolean): number[] {
  return file.pages.flatMap((page, index) => (isBad(page, index + 1) ? [index + 1] : []));
}

function isSameSize(actual: Size, expected: Size): boolean {
  return Math.abs(actual.width - expected.width) < TOLERANCE && Math.abs(actual.height - expected.height) < TOLERANCE;
}

/** What KDP allows on a page. The wider margin is on the side of the spine. */
function areaInsideMargins({ trim, bleed }: InteriorFormat, pageCount: number, pageNumber: number): Area {
  const { width, height } = interiorPageSize(trim, bleed);
  const [inside, outside] = [minInsideMargin(pageCount), minOutsideMargin(bleed)];
  const isRightHandPage = pageNumber % 2 === 1;
  return {
    left: isRightHandPage ? inside : outside,
    right: width - (isRightHandPage ? outside : inside),
    bottom: outside,
    top: height - outside,
  };
}

function isInside(text: Area, area: Area): boolean {
  return (
    text.left >= area.left - TOLERANCE && text.right <= area.right + TOLERANCE &&
    text.bottom >= area.bottom - TOLERANCE && text.top <= area.top + TOLERANCE
  );
}

function overlaps(text: PlacedText, area: Area): boolean {
  return text.left < area.right && text.right > area.left && text.bottom < area.top && text.top > area.bottom;
}
