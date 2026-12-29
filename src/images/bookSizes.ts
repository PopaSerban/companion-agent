export const DPI = 300;
/** What the printer cuts off at the top, the bottom and the outer side, in inches. */
const BLEED = 0.125;

/** Trim sizes in inches. */
const SIZES = {
  '5x8': [5, 8],
  '6x9': [6, 9],
  '7x10': [7, 10],
  '8x10': [8, 10],
  '8.5x8.5': [8.5, 8.5],
  '8.5x11': [8.5, 11],
} as const;
export type BookSize = keyof typeof SIZES;
export const BOOK_SIZES = Object.keys(SIZES) as [BookSize, ...BookSize[]];

/** One side of a sheet with bleed on the three sides that are cut. Covers and inside pages are the same here. */
export function pixelsWithBleed(size: BookSize) {
  const [width, height] = SIZES[size];
  return { width: Math.round((width + BLEED) * DPI), height: Math.round((height + 2 * BLEED) * DPI) };
}
