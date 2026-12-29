/** How good, and how expensive, the models behind a word list are. */
export const LEVELS = ['smart', 'expert'] as const;
export type Level = (typeof LEVELS)[number];

/** In dollars at API prices. Planning costs about the same for any book, the lists grow with it. */
const LIMITS: Record<Level, { perBook: number; perPuzzle: number }> = {
  smart: { perBook: 0.2, perPuzzle: 0.003 },
  expert: { perBook: 1, perPuzzle: 0.04 },
};

/** Well above what a book normally needs, so only a loop that gets nowhere reaches it. */
export function spendingLimit(level: Level, puzzles: number): number {
  const { perBook, perPuzzle } = LIMITS[level];
  return perBook + perPuzzle * puzzles;
}
