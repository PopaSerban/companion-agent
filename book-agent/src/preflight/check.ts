import { z } from 'zod';
import type { TitleText } from '../book.ts';
import {
  BARCODE_AREA, BLEED, COVER_SAFE_MARGIN, coverSize, MIN_FONT_POINTS, MIN_OUTSIDE_MARGIN, MIN_IMAGE_DPI, minInsideMargin,
  pageLimits, SPINE_TEXT_CLEARANCE, spineWidth, TRIM_SIZES, type PaperName, type Size, type TrimName,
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
type Area = { left: number; right: number; bottom: number; top: number };

/** About a tenth of a point, to absorb rounding in the PDF. */
const TOLERANCE = 0.0015;
const MAX_FILE_BYTES = 650 * 1024 * 1024;

export function checkInterior(file: PdfFile, settings: Paperback, plan: TitleText): Check[] {
  const pageCount = file.pages.length;
  const trim = TRIM_SIZES[settings.trim];
  const { min, max } = pageLimits(settings.trim, settings.paper);
  const wrongSize = pagesWhere(file, (page) => !isSameSize(page, trim));
  const outsideMargins = pagesWhere(file, (page, number) => {
    const area = areaInsideMargins(trim, pageCount, number);
    return page.texts.some((text) => !isInside(text, area));
  });

  return [
    check(
      'Page count',
      pageCount >= min && pageCount <= max && pageCount % 2 === 0,
      `${pageCount} pages; KDP accepts ${min} to ${max} for this size and paper`,
      'Change the number of puzzles or drawings.',
    ),
    checkPages('Page size', wrongSize, `all pages are ${trim.width} × ${trim.height} in`, 'Build the book again after changing its trim size.'),
    checkPages('Margins', outsideMargins, 'all text is inside the margins', 'Move the text on these pages inward.'),
    checkTitle(file.pages[0]?.texts ?? [], plan),
    ...commonChecks(file),
  ];
}

/** The rules for pictures. `problems` holds what cleaning found in each drawing, in book order. */
export function checkDrawings(
  images: readonly PlacedImage[], { trim }: Paperback, pageCount: number, problems: readonly (readonly string[])[],
): Check[] {
  const outside = images.filter((image) => !isInside(image, areaInsideMargins(TRIM_SIZES[trim], pageCount, image.pageNumber)));
  const lowest = Math.min(...images.map(({ dpi }) => dpi));
  const flawed = problems.flatMap((found, index) => (found.length > 0 ? [`drawing ${index + 1}: ${found.join(', ')}`] : []));
  return [
    check('Number of drawings', images.length === problems.length, `${images.length} of ${problems.length} are printed`, 'Build the book again.'),
    checkPages('Drawing margins', outside.map(({ pageNumber }) => pageNumber), 'all drawings are inside the margins', 'Build the book again.'),
    check(
      'Drawing resolution',
      lowest >= MIN_IMAGE_DPI,
      `at least ${Math.floor(lowest)} dots per inch; KDP asks for ${MIN_IMAGE_DPI}`,
      'Use larger drawings.',
    ),
    check(
      'Clean drawings',
      flawed.length === 0,
      flawed.length === 0 ? 'no cut edges, shading or large black areas' : flawed.join('; '),
      'Delete these files from the drawings folder and build again, or repair them.',
    ),
  ];
}

export function checkCover(file: PdfFile, settings: Paperback, plan: TitleText, interiorPages: number): Check[] {
  const expected = coverSize(settings.trim, interiorPages, settings.paper);
  const page = file.pages[0] ?? { width: 0, height: 0, texts: [] };
  const trim = TRIM_SIZES[settings.trim];
  const spine = spineWidth(interiorPages, settings.paper);
  const safe = BLEED + COVER_SAFE_MARGIN;
  const spineLeft = BLEED + trim.width;
  const vertical = { bottom: safe, top: expected.height - safe };
  const areas: Area[] = [
    { ...vertical, left: safe, right: spineLeft - COVER_SAFE_MARGIN },
    { ...vertical, left: spineLeft + SPINE_TEXT_CLEARANCE, right: spineLeft + spine - SPINE_TEXT_CLEARANCE },
    { ...vertical, left: spineLeft + spine + COVER_SAFE_MARGIN, right: expected.width - safe },
  ];
  const barcode = {
    right: spineLeft - COVER_SAFE_MARGIN,
    left: spineLeft - COVER_SAFE_MARGIN - BARCODE_AREA.width,
    bottom: safe,
    top: safe + BARCODE_AREA.height,
  };
  const misplaced = page.texts.filter((text) => !areas.some((area) => isInside(text, area)));
  const onBarcode = page.texts.filter((text) => overlaps(text, barcode));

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
    ...commonChecks(file),
  ];
}

function commonChecks(file: PdfFile): Check[] {
  const smallest = Math.min(...file.pages.flatMap((page) => page.texts.map(({ fontSize }) => fontSize)));
  const fonts = file.unembeddedFonts;
  return [
    check(
      'Text size',
      smallest >= MIN_FONT_POINTS,
      `smallest text is ${smallest.toFixed(1)} pt; KDP needs ${MIN_FONT_POINTS} pt`,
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
  // Long titles wrap, so the lines are joined and compared without spaces.
  const printed = texts.map(({ text }) => text).join('').replace(/\s/g, '');
  const passed = printed.includes(title.replace(/\s/g, ''));
  return check('Title', passed, passed ? `reads "${title}"` : `"${title}" was not found`, 'Print the title exactly as planned.');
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
function areaInsideMargins(trim: Size, pageCount: number, pageNumber: number): Area {
  const inside = minInsideMargin(pageCount);
  const isRightHandPage = pageNumber % 2 === 1;
  return {
    left: isRightHandPage ? inside : MIN_OUTSIDE_MARGIN,
    right: trim.width - (isRightHandPage ? MIN_OUTSIDE_MARGIN : inside),
    bottom: MIN_OUTSIDE_MARGIN,
    top: trim.height - MIN_OUTSIDE_MARGIN,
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
