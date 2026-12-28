type Ink = readonly [cyan: number, magenta: number, yellow: number, black: number];

/** The cover colors as printing inks. White text must stay readable on each background. */
const PALETTES = {
  forest: { background: [0.85, 0.35, 0.55, 0.35], pattern: [0.8, 0.3, 0.5, 0.22], accent: [0, 0.2, 0.85, 0] },
  ocean: { background: [0.9, 0.7, 0.2, 0.25], pattern: [0.82, 0.6, 0.12, 0.12], accent: [0, 0.35, 0.8, 0] },
  plum: { background: [0.45, 0.85, 0.3, 0.35], pattern: [0.4, 0.78, 0.25, 0.22], accent: [0, 0.12, 0.6, 0] },
  brick: { background: [0.2, 0.85, 0.8, 0.3], pattern: [0.16, 0.76, 0.7, 0.2], accent: [0, 0.12, 0.45, 0] },
  teal: { background: [0.95, 0.35, 0.35, 0.3], pattern: [0.85, 0.28, 0.3, 0.2], accent: [0, 0.4, 0.5, 0] },
  charcoal: { background: [0.6, 0.5, 0.4, 0.6], pattern: [0.5, 0.42, 0.35, 0.48], accent: [0.45, 0, 0.35, 0] },
} as const satisfies Record<string, Palette>;

export type Palette = { background: Ink; pattern: Ink; accent: Ink };
export type PaletteName = keyof typeof PALETTES;

/** What a form shows as color samples: the inks as a PDF reader shows them on screen. */
export const COVER_PALETTES: readonly { name: PaletteName; background: string; accent: string }[] = [
  { name: 'forest', background: '#1c605b', accent: '#ffc94f' },
  { name: 'ocean', background: '#1b4576', accent: '#ffae50' },
  { name: 'plum', background: '#6a2e58', accent: '#ffdc82' },
  { name: 'brick', background: '#9f342b', accent: '#ffdf9e' },
  { name: 'teal', background: '#056577', accent: '#ffa880' },
  { name: 'charcoal', background: '#333a41', accent: '#87d6ba' },
];

/** The later ones are only used when chosen, so that a book without a choice keeps the colors it had. */
const AUTOMATIC: readonly PaletteName[] = ['forest', 'ocean', 'plum'];

export function choosePalette(name: PaletteName | undefined, seed: number): Palette {
  return PALETTES[name ?? AUTOMATIC[seed % AUTOMATIC.length]!];
}
