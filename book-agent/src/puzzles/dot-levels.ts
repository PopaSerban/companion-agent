import type { Difficulty } from './difficulty.ts';

/** The square that holds a connect-the-dots picture is this many units wide. */
export const DOT_UNITS = 1000;

/** The size of the numbers in units, and the most dots. More dots need smaller numbers. */
export const DOT_LEVELS: Record<Difficulty, { numberSize: number; maxDots: number }> = {
  easy: { numberSize: 36, maxDots: 40 },
  medium: { numberSize: 30.5, maxDots: 65 },
  // Three digits would need more room between the dots.
  hard: { numberSize: 22.5, maxDots: 99 },
};

/** How many animals pass every check. No animal comes twice in a book, so this is also the most puzzles. */
export const DOT_PICTURES: Record<Difficulty, number> = { easy: 69, medium: 80, hard: 84 };
