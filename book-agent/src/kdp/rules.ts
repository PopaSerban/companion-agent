/**
 * Amazon KDP paperback print rules, in inches.
 *
 * This is the only place that knows KDP's numbers. Sources:
 * - margins and bleed: https://kdp.amazon.com/en_US/help/topic/GVBQ3CMEQW3W2VL6
 * - page limits: https://kdp.amazon.com/en_US/help/topic/G201834180
 * - cover and spine: https://kdp.amazon.com/en_US/help/topic/G201953020
 * - images: https://kdp.amazon.com/en_US/help/topic/G202169030
 */

export const POINTS_PER_INCH = 72;
export const BLEED = 0.125;
export const MIN_FONT_POINTS = 7;
export const MIN_LINE_POINTS = 0.75;
export const MIN_IMAGE_DPI = 300;

/** KDP says both "at least 79" and "more than 79" pages. 80 satisfies both. */
export const MIN_PAGES_FOR_SPINE_TEXT = 80;
export const SPINE_TEXT_CLEARANCE = 0.0625;
export const COVER_SAFE_MARGIN = 0.25;
export const BARCODE_AREA = { width: 2, height: 1.2 };
export const MAX_TITLE_LENGTH = 199;
const PLACEHOLDER_AUTHORS = [
  'sample author', 'example author', 'test author', 'author name', 'your name', 'author', 'unknown', 'n/a', 'na', 'none', 'null',
  'blank', 'test', 'not applicable',
];
/** A name that was never filled in must not reach a printed book. */
export function isPlaceholderAuthor(author: string): boolean {
  return PLACEHOLDER_AUTHORS.includes(author.trim().replace(/\s+/g, ' ').toLowerCase());
}

/** HTML tags count. */
export const MAX_DESCRIPTION_LENGTH = 4000;
export const MAX_KEYWORDS = 7;
/** KDP's help pages give no number. This is the widely reported size of a keyword box. */
export const MAX_KEYWORD_LENGTH = 50;

export const TRIM_SIZES = {
  '6x9': { width: 6, height: 9 },
  '7x10': { width: 7, height: 10 },
  '8x10': { width: 8, height: 10 },
  '8.5x8.5': { width: 8.5, height: 8.5 },
  '8.5x11': { width: 8.5, height: 11 },
} as const;

export const PAPERS = {
  white: { thickness: 0.002252 },
  cream: { thickness: 0.0025 },
} as const;

export type TrimName = keyof typeof TRIM_SIZES;
export type PaperName = keyof typeof PAPERS;
export type Size = { width: number; height: number };
/** Measured from the top left corner. */
export type Rectangle = Size & { x: number; y: number };

const MIN_PAGES = 24;

const MAX_PAGES: Record<TrimName, Record<PaperName, number>> = {
  '6x9': { white: 828, cream: 776 },
  '7x10': { white: 828, cream: 776 },
  '8x10': { white: 828, cream: 776 },
  '8.5x8.5': { white: 590, cream: 550 },
  '8.5x11': { white: 590, cream: 550 },
};

const INSIDE_MARGINS = [
  { upToPages: 150, margin: 0.375 },
  { upToPages: 300, margin: 0.5 },
  { upToPages: 500, margin: 0.625 },
  { upToPages: 700, margin: 0.75 },
  { upToPages: 828, margin: 0.875 },
];

export const MIN_OUTSIDE_MARGIN = 0.25;

/** Measured from the edge of the PDF page, which includes the bleed. */
export function minOutsideMargin(bleed: boolean): number {
  return bleed ? MIN_OUTSIDE_MARGIN + BLEED : MIN_OUTSIDE_MARGIN;
}

/** An inside page in the PDF. Bleed goes on every side except the one at the spine. */
export function interiorPageSize(trim: TrimName, bleed: boolean): Size {
  const { width, height } = TRIM_SIZES[trim];
  return bleed ? { width: width + BLEED, height: height + BLEED * 2 } : { width, height };
}

/** Inches as PDF points. */
export function inches(value: number): number {
  return value * POINTS_PER_INCH;
}

/** KDP prints on both sides of a sheet, so it rounds an odd page count up. */
export function printedPageCount(pages: number): number {
  return pages + (pages % 2);
}

export function minInsideMargin(pages: number): number {
  const band = INSIDE_MARGINS.find(({ upToPages }) => pages <= upToPages);
  if (!band) throw new Error(`KDP does not print paperbacks with ${pages} pages.`);
  return band.margin;
}

export function pageLimits(trim: TrimName, paper: PaperName): { min: number; max: number } {
  return { min: MIN_PAGES, max: MAX_PAGES[trim][paper] };
}

export function spineWidth(pages: number, paper: PaperName): number {
  return printedPageCount(pages) * PAPERS[paper].thickness;
}

/** Full wrap: back cover, spine and front cover on one sheet, with bleed on all sides. */
export function coverSize(trim: TrimName, pages: number, paper: PaperName): Size {
  const { width, height } = TRIM_SIZES[trim];
  return {
    width: BLEED + width + spineWidth(pages, paper) + width + BLEED,
    height: BLEED + height + BLEED,
  };
}

export type CoverGuides = {
  /** Where the sheet is cut. */
  trim: Rectangle;
  front: Rectangle;
  back: Rectangle;
  spine: Rectangle;
  barcode: Rectangle;
  /** Text must stay inside these. A thin spine has none, because KDP allows no text on it. */
  safe: { front: Rectangle; back: Rectangle; spine: Rectangle | null };
};

/** The parts of the cover sheet, in inches. */
export function coverGuides(trim: TrimName, pages: number, paper: PaperName): CoverGuides {
  const { width, height } = TRIM_SIZES[trim];
  const sheet = coverSize(trim, pages, paper);
  const back = { x: BLEED, y: BLEED, width, height };
  const spine = { ...back, x: back.x + width, width: spineWidth(pages, paper) };
  const front = { ...back, x: spine.x + spine.width };
  const safeBack = shrink(back, COVER_SAFE_MARGIN, COVER_SAFE_MARGIN);
  return {
    trim: { ...back, width: sheet.width - BLEED * 2 },
    front,
    back,
    spine,
    barcode: {
      ...BARCODE_AREA,
      x: safeBack.x + safeBack.width - BARCODE_AREA.width,
      y: safeBack.y + safeBack.height - BARCODE_AREA.height,
    },
    safe: {
      front: shrink(front, COVER_SAFE_MARGIN, COVER_SAFE_MARGIN),
      back: safeBack,
      spine: pages < MIN_PAGES_FOR_SPINE_TEXT ? null : shrink(spine, SPINE_TEXT_CLEARANCE, COVER_SAFE_MARGIN),
    },
  };
}

function shrink({ x, y, width, height }: Rectangle, sides: number, ends: number): Rectangle {
  return { x: x + sides, y: y + ends, width: width - sides * 2, height: height - ends * 2 };
}
