import type { BookPlan, BookSettings } from '../book.ts';
import {
  BARCODE_AREA, BLEED, COVER_SAFE_MARGIN, coverSize, MIN_FONT_POINTS, MIN_OUTSIDE_MARGIN, minInsideMargin,
  pageLimits, SPINE_TEXT_CLEARANCE, spineWidth, TRIM_SIZES, type Size,
} from '../kdp/rules.ts';
import type { PdfFile, PlacedText } from './read-pdf.ts';

export type Check = { name: string; passed: boolean; detail: string };
type Area = { left: number; right: number; bottom: number; top: number };

/** About a tenth of a point, to absorb rounding in the PDF. */
const TOLERANCE = 0.0015;
const MAX_FILE_BYTES = 650 * 1024 * 1024;

export function checkInterior(file: PdfFile, settings: BookSettings, plan: BookPlan): Check[] {
  const pageCount = file.pages.length;
  const trim = TRIM_SIZES[settings.trim];
  const { min, max } = pageLimits(settings.trim, settings.paper);
  const wrongSize = pagesWhere(file, (page) => !isSameSize(page, trim));
  const outsideMargins = pagesWhere(file, (page, number) => {
    const inside = minInsideMargin(pageCount);
    const isRightHandPage = number % 2 === 1;
    const area = {
      left: isRightHandPage ? inside : MIN_OUTSIDE_MARGIN,
      right: trim.width - (isRightHandPage ? MIN_OUTSIDE_MARGIN : inside),
      bottom: MIN_OUTSIDE_MARGIN,
      top: trim.height - MIN_OUTSIDE_MARGIN,
    };
    return page.texts.some((text) => !isInside(text, area));
  });

  return [
    {
      name: 'Page count',
      passed: pageCount >= min && pageCount <= max && pageCount % 2 === 0,
      detail: `${pageCount} pages; KDP accepts ${min} to ${max} for this size and paper`,
    },
    { name: 'Page size', ...noneOf(wrongSize, `all pages are ${trim.width} × ${trim.height} in`) },
    { name: 'Margins', ...noneOf(outsideMargins, 'all text is inside the margins') },
    titleCheck(file.pages[0]?.texts ?? [], plan),
    ...commonChecks(file),
  ];
}

export function checkCover(file: PdfFile, settings: BookSettings, plan: BookPlan, interiorPages: number): Check[] {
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
    {
      name: 'Cover size',
      passed: file.pages.length === 1 && isSameSize(page, expected),
      detail:
        `${page.width.toFixed(3)} × ${page.height.toFixed(3)} in; ` +
        `${interiorPages} pages need ${expected.width.toFixed(3)} × ${expected.height.toFixed(3)} in`,
    },
    { name: 'Safe area', ...noText(misplaced, 'all text keeps clear of the edges and the spine folds') },
    { name: 'Barcode area', ...noText(onBarcode, 'left clear') },
    titleCheck(page.texts, plan),
    ...commonChecks(file),
  ];
}

function commonChecks(file: PdfFile): Check[] {
  const sizes = file.pages.flatMap((page) => page.texts.map(({ fontSize }) => fontSize));
  const smallest = Math.min(...sizes);
  return [
    {
      name: 'Text size',
      passed: smallest >= MIN_FONT_POINTS,
      detail: `smallest text is ${smallest.toFixed(1)} pt; KDP needs ${MIN_FONT_POINTS} pt`,
    },
    {
      name: 'Embedded fonts',
      passed: file.unembeddedFonts.length === 0,
      detail: file.unembeddedFonts.length === 0 ? 'all fonts are embedded' : `missing: ${file.unembeddedFonts.join(', ')}`,
    },
    { name: 'No metadata', passed: !file.hasMetadata, detail: file.hasMetadata ? 'metadata found' : 'none found' },
    {
      name: 'File size',
      passed: file.bytes <= MAX_FILE_BYTES,
      detail: `${(file.bytes / 1024 / 1024).toFixed(1)} MB; the limit is 650 MB`,
    },
  ];
}

function titleCheck(texts: readonly PlacedText[], { title }: BookPlan): Check {
  // Long titles wrap, so the lines are joined and compared without spaces.
  const printed = texts.map(({ text }) => text).join('').replace(/\s/g, '');
  const passed = printed.includes(title.replace(/\s/g, ''));
  return { name: 'Title', passed, detail: passed ? `reads "${title}"` : `"${title}" was not found` };
}

function pagesWhere(file: PdfFile, isBad: (page: PdfFile['pages'][number], number: number) => boolean): number[] {
  return file.pages.flatMap((page, index) => (isBad(page, index + 1) ? [index + 1] : []));
}

function noneOf(pages: readonly number[], success: string): Omit<Check, 'name'> {
  return { passed: pages.length === 0, detail: pages.length === 0 ? success : `problem on pages ${pages.join(', ')}` };
}

function noText(texts: readonly PlacedText[], success: string): Omit<Check, 'name'> {
  const found = texts.map(({ text }) => `"${text}"`).join(', ');
  return { passed: texts.length === 0, detail: texts.length === 0 ? success : `misplaced: ${found}` };
}

function isSameSize(actual: Size, expected: Size): boolean {
  return Math.abs(actual.width - expected.width) < TOLERANCE && Math.abs(actual.height - expected.height) < TOLERANCE;
}

function isInside(text: PlacedText, area: Area): boolean {
  return (
    text.left >= area.left - TOLERANCE && text.right <= area.right + TOLERANCE &&
    text.bottom >= area.bottom - TOLERANCE && text.top <= area.top + TOLERANCE
  );
}

function overlaps(text: PlacedText, area: Area): boolean {
  return text.left < area.right && text.right > area.left && text.bottom < area.top && text.top > area.bottom;
}
