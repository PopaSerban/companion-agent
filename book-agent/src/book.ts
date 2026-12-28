import { z } from 'zod';
import { MAX_TITLE_LENGTH, PAPERS, TRIM_SIZES, type PaperName, type TrimName } from './kdp/rules.ts';

const trimNames = Object.keys(TRIM_SIZES) as [TrimName, ...TrimName[]];
const paperNames = Object.keys(PAPERS) as [PaperName, ...PaperName[]];

/** Everything that decides how the pages look. */
export const printSettingsSchema = z.strictObject({
  author: z.string().trim().min(1).max(80),
  puzzles: z.int().min(1).max(200),
  wordsPerPuzzle: z.int().min(6).max(24),
  gridSize: z.int().min(10).max(20),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  trim: z.enum(trimNames),
  paper: z.enum(paperNames),
  seed: z.int().min(0),
});
export type PrintSettings = z.infer<typeof printSettingsSchema>;

/** What the person asks for. Saved as book.json in the book's folder. */
export const bookSettingsSchema = z.strictObject({
  ...printSettingsSchema.shape,
  slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, digits and single hyphens.'),
  theme: z.string().trim().min(3).max(200),
  audience: z.enum(['kids', 'teens', 'adults', 'seniors']),
});
export type BookSettings = z.infer<typeof bookSettingsSchema>;

const titleText = {
  title: z.string().trim().min(3).max(80),
  subtitle: z.string().trim().min(3).max(120),
};
const coverText = { ...titleText, backCoverText: z.string().trim().min(40).max(600) };
const fitsTitleLimit = ({ title, subtitle }: { title: string; subtitle: string }) =>
  title.length + subtitle.length <= MAX_TITLE_LENGTH;
const titleLimit = { message: `Title and subtitle together must stay under ${MAX_TITLE_LENGTH + 1} characters.` };

/** The words on the title page. */
export const titleTextSchema = z.strictObject(titleText).refine(fitsTitleLimit, titleLimit);
export type TitleText = z.infer<typeof titleTextSchema>;

/** The words on the cover. */
export const coverTextSchema = z.strictObject(coverText).refine(fitsTitleLimit, titleLimit);
export type CoverText = z.infer<typeof coverTextSchema>;

/** The words on the cover and one theme per puzzle. */
export const bookPlanSchema = z
  .strictObject({
    ...coverText,
    puzzleThemes: z.array(
      z.strictObject({
        title: z.string().trim().min(2).max(32),
        scope: z.string().trim().min(5).max(200),
      }),
    ),
  })
  .refine(fitsTitleLimit, titleLimit);
export type BookPlan = z.infer<typeof bookPlanSchema>;
export type PuzzleTheme = BookPlan['puzzleThemes'][number];

export const puzzleWordsSchema = z.array(z.strictObject({ title: z.string(), words: z.array(z.string()) }));
export type PuzzleWords = z.infer<typeof puzzleWordsSchema>[number];
