import type { CoverColors } from './content.ts';

export const WHITE = '#ffffff';
export const DARK = '#16202a';
/** What WCAG asks for small text. */
const READABLE = 4.5;

export const COVER_COLORS = [
  { name: 'rose', label: 'Rose', background: '#f9c6d7', pattern: '#f4a9c1', accent: '#a51e57', words: ['#ffb3cc', '#ffe08a', '#b8e3c6', '#bcd9f7', '#dcc6f5'] },
  { name: 'sky', label: 'Sky', background: '#bfe0f5', pattern: '#a0cfec', accent: '#1b4576', words: ['#ffd98a', '#a9d8f5', '#ffc2b8', '#c0e8bf', '#dccbf5'] },
  { name: 'mint', label: 'Mint', background: '#c5ead8', pattern: '#a4dac1', accent: '#0f5e50', words: ['#a8e0c4', '#ffe08a', '#ffc4b0', '#bddcf5', '#e2ccf2'] },
  { name: 'sunny', label: 'Sunny', background: '#ffe39b', pattern: '#fbd170', accent: '#9a3412', words: ['#ffd15c', '#ffc0a6', '#bfe5c2', '#b9dcf4', '#e0c9f2'] },
  { name: 'lavender', label: 'Lavender', background: '#dccff2', pattern: '#c8b5e8', accent: '#51308f', words: ['#d5bff5', '#ffe08a', '#ffc0cf', '#b9e2f2', '#c5e8c0'] },
  { name: 'night', label: 'Night', background: '#24365c', pattern: '#33497a', accent: '#ffc94f', words: ['#ffdc82', '#aee3d3', '#ffc0b0', '#bcd6f7', '#dcc8f5'] },
] as const satisfies readonly ({ name: string; label: string } & CoverColors)[];
export type CoverColorName = (typeof COVER_COLORS)[number]['name'];

/** From WCAG: 0 is black and 1 is white. */
function luminance(hex: string): number {
  const [red, green, blue] = [1, 3, 5].map((at) => {
    const share = parseInt(hex.slice(at, at + 2), 16) / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  }) as [number, number, number];
  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(one: string, other: string): number {
  const [low, high] = [luminance(one), luminance(other)].sort((a, b) => a - b) as [number, number];
  return (high + 0.05) / (low + 0.05);
}

/** The wished color if it can be read on the background, otherwise white or dark. */
export function readableOn(background: string, wish?: string): string {
  if (wish && contrast(wish, background) >= READABLE) return wish;
  return contrast(background, WHITE) >= contrast(background, DARK) ? WHITE : DARK;
}
