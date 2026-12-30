import { z } from 'zod';
import { COVER_COLORS } from './cover/colors.ts';
import { COVER_MOTIFS, COVER_TEMPLATES } from './cover/content.ts';
import { MAX_TITLE_LENGTH, PAPERS, TRIM_SIZES, type PaperName, type TrimName } from './kdp/rules.ts';
import { DIFFICULTIES } from './puzzles/difficulty.ts';
import { SHAPES } from './puzzles/shapes.ts';
import { readyPagesSchema } from './ready-pages.ts';
import { styleSchema } from './style.ts';
import { LEVELS } from './words/levels.ts';

const trimNames = Object.keys(TRIM_SIZES) as [TrimName, ...TrimName[]];
const paperNames = Object.keys(PAPERS) as [PaperName, ...PaperName[]];

export const authorSchema = z.string().trim().min(1).max(80);

export const DETAILS = ['simple', 'medium', 'detailed'] as const;
/** One look for all drawings of a book. */
export const LOOKS = ['storybook', 'cute', 'natural', 'ornamental'] as const;
export type Look = (typeof LOOKS)[number];

/** A drawing to color on the right of every page of puzzles. */
export const facingDrawingsSchema = z.strictObject({
  detail: z.enum(DETAILS),
  look: z.enum(LOOKS).optional(),
  /** Prints the drawings up to the cut edge of the page. On unless it is false. */
  bleed: z.boolean().optional(),
});
export type FacingDrawings = z.infer<typeof facingDrawingsSchema>;

/** A cover template with its pattern and colors. Without it, a book has the plain cover. */
export const coverStyleSchema = z.strictObject({
  template: z.enum(COVER_TEMPLATES.map(({ name }) => name)),
  motif: z.enum(COVER_MOTIFS.map(({ name }) => name)).optional(),
  colors: z.enum(COVER_COLORS.map(({ name }) => name)).optional(),
});
export type CoverStyle = z.infer<typeof coverStyleSchema>;

/**
 * New books have version 2: words run evenly in all directions, and title lines are about equally long.
 * A book without it was made before and keeps its puzzles and pages when it is built again.
 */
export const LAYOUT_VERSION = 2;
const layoutVersion = z.literal(LAYOUT_VERSION).optional();

const common = {
  author: authorSchema,
  puzzles: z.int().min(1).max(200),
  difficulty: z.enum(DIFFICULTIES),
  trim: z.enum(trimNames),
  paper: z.enum(paperNames),
  seed: z.int().min(0),
  style: styleSchema.optional(),
  readyPages: readyPagesSchema.optional(),
  facingDrawings: facingDrawingsSchema.optional(),
  cover: coverStyleSchema.optional(),
  layoutVersion,
};
/** A promise to the reader: a book whose puzzle text would be smaller than 16 pt is refused. */
const largePrint = z.boolean().optional();
export const MIN_WORDS = 6;
/** One puzzle fills the page. Two or four make a shorter book that costs less to print. */
export const PUZZLES_PER_PAGE = [1, 2, 4] as const;
const puzzlesPerPage = z.literal(PUZZLES_PER_PAGE).optional();

export const wordSearchSettingsSchema = z.strictObject({
  kind: z.literal('word-search'),
  ...common,
  largePrint,
  wordsPerPuzzle: z.int().min(MIN_WORDS).max(24),
  /** Letters per side. A shape is cut out of this square. */
  gridSize: z.int().min(10).max(20),
  shape: z.enum(SHAPES).optional(),
});
/** The same grid with digits. Without a list, the numbers are made up. */
export const numberSearchSettingsSchema = wordSearchSettingsSchema.extend({ kind: z.literal('number-search') });
export const wordScrambleSettingsSchema = z.strictObject({
  kind: z.literal('word-scramble'), ...common, largePrint, wordsPerPuzzle: z.int().min(MIN_WORDS).max(24),
});
export const missingVowelsSettingsSchema = wordScrambleSettingsSchema.extend({ kind: z.literal('missing-vowels') });
/** Every page is a puzzle with one, two or four words to guess. */
export const hangmanSettingsSchema = z.strictObject({
  kind: z.literal('hangman'), ...common, largePrint, wordsPerPuzzle: z.literal([1, 2, 4]),
});
export const crosswordSettingsSchema = z.strictObject({
  kind: z.literal('crossword'),
  ...common,
  wordsPerPuzzle: z.int().min(MIN_WORDS).max(24),
  /** The most cells per side. */
  gridSize: z.int().min(10).max(20),
});
export const sudokuSettingsSchema = z.strictObject({ kind: z.literal('sudoku'), ...common, puzzlesPerPage, largePrint });
export const mazeSettingsSchema = z.strictObject({ kind: z.literal('maze'), ...common, puzzlesPerPage });
/** Four texts on a page would leave no room to write. */
export const cryptogramSettingsSchema = z.strictObject({
  kind: z.literal('cryptogram'), ...common, puzzlesPerPage: z.literal([1, 2]).optional(), largePrint,
});
/** Every picture is a different animal and fills a page. */
export const connectDotsSettingsSchema = z.strictObject({
  kind: z.literal('connect-dots'), ...common, largePrint,
  /** The how-to page holds the license of the pictures, so it always stays. */
  readyPages: readyPagesSchema.omit({ howToPlay: true }).optional(),
});

/** Everything that decides how the pages look. */
export const printSettingsSchema = z.discriminatedUnion('kind', [
  wordSearchSettingsSchema, crosswordSettingsSchema, sudokuSettingsSchema, mazeSettingsSchema, cryptogramSettingsSchema,
  connectDotsSettingsSchema, numberSearchSettingsSchema, wordScrambleSettingsSchema, missingVowelsSettingsSchema,
  hangmanSettingsSchema,
]);
export type PrintSettings = z.infer<typeof printSettingsSchema>;
export type WordSearchSettings = z.infer<typeof wordSearchSettingsSchema>;
export type NumberSearchSettings = z.infer<typeof numberSearchSettingsSchema>;
export type WordScrambleSettings = z.infer<typeof wordScrambleSettingsSchema>;
export type MissingVowelsSettings = z.infer<typeof missingVowelsSettingsSchema>;
export type HangmanSettings = z.infer<typeof hangmanSettingsSchema>;
export type CrosswordSettings = z.infer<typeof crosswordSettingsSchema>;
export type SudokuSettings = z.infer<typeof sudokuSettingsSchema>;
export type MazeSettings = z.infer<typeof mazeSettingsSchema>;
export type ConnectDotsSettings = z.infer<typeof connectDotsSettingsSchema>;
export type CryptogramSettings = z.infer<typeof cryptogramSettingsSchema>;

export const coloringSettingsSchema = z.strictObject({
  kind: z.literal('coloring'),
  author: common.author,
  /** Ten make the 24 pages that KDP needs at least. */
  drawings: z.int().min(10).max(100),
  detail: z.enum(DETAILS),
  look: z.enum(LOOKS).optional(),
  cover: common.cover,
  trim: common.trim,
  paper: common.paper,
  seed: common.seed,
  style: common.style,
  layoutVersion,
});
export type ColoringSettings = z.infer<typeof coloringSettingsSchema>;

export const slugSchema = z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/, 'Use lowercase letters, digits and single hyphens.');
const request = {
  slug: slugSchema,
  theme: z.string().trim().min(3).max(200),
  audience: z.enum(['kids', 'teens', 'adults', 'seniors']),
  /** Right words that no dictionary has, such as names. */
  knownWords: z.array(z.string()).optional(),
};

/** Books made before there were levels have none. */
const wordListRequest = { ...request, level: z.enum(LEVELS).optional() };

/** What the person asks for. Saved as book.json in the book's folder. */
export const bookSettingsSchema = z.discriminatedUnion('kind', [
  wordSearchSettingsSchema.extend(wordListRequest), crosswordSettingsSchema.extend(request), sudokuSettingsSchema.extend(request), mazeSettingsSchema.extend(request),
  cryptogramSettingsSchema.extend(request), connectDotsSettingsSchema.extend(request),
  numberSearchSettingsSchema.extend(request), wordScrambleSettingsSchema.extend(wordListRequest),
  missingVowelsSettingsSchema.extend(wordListRequest), hangmanSettingsSchema.extend(wordListRequest), coloringSettingsSchema.extend(request),
]);
export type BookSettings = z.infer<typeof bookSettingsSchema>;
export type ColoringBook = Extract<BookSettings, { kind: 'coloring' }>;
export type PuzzleBook = Exclude<BookSettings, ColoringBook>;
/** Whether an image model draws some of its pages. */
export function hasDrawings(settings: BookSettings): boolean {
  return settings.kind === 'coloring' || settings.facingDrawings !== undefined;
}

/** Books for which Claude writes word lists. */
export type WordListBook = Extract<BookSettings, { kind: 'word-search' | 'word-scramble' | 'missing-vowels' | 'hangman' }>;
export type CryptogramBook = Extract<BookSettings, { kind: 'cryptogram' }>;
export type CrosswordBook = Extract<BookSettings, { kind: 'crossword' }>;

/** The most characters that fit each place. */
export const MAX_TEXT_LENGTHS = { title: 80, subtitle: 120, backCoverText: 600 } as const;
const title = z.string().trim().min(3).max(MAX_TEXT_LENGTHS.title);
const subtitle = z.string().trim().min(3).max(MAX_TEXT_LENGTHS.subtitle);
const backCoverText = z.string().trim().max(MAX_TEXT_LENGTHS.backCoverText);
const coverText = { title, subtitle, backCoverText: backCoverText.min(40) };
const fitsTitleLimit = ({ title, subtitle = '' }: { title: string; subtitle?: string | undefined }) =>
  title.length + subtitle.length <= MAX_TITLE_LENGTH;
const titleLimit = { message: `Title and subtitle together must stay under ${MAX_TITLE_LENGTH + 1} characters.` };

/** The words on the title page. KDP needs no subtitle. */
export const titleTextSchema = z.strictObject({ title, subtitle: subtitle.optional() }).refine(fitsTitleLimit, titleLimit);
export type TitleText = z.infer<typeof titleTextSchema>;

/** The words on the cover. A person may start with only a title. */
export const coverTextSchema = z
  .strictObject({ title, subtitle: subtitle.optional(), backCoverText: backCoverText.min(1).optional() })
  .refine(fitsTitleLimit, titleLimit);
export type CoverText = z.infer<typeof coverTextSchema>;

export const puzzleThemeSchema = z.strictObject({
  title: z.string().trim().min(2).max(32), scope: z.string().trim().min(5).max(200),
});
const puzzleThemes = z.array(puzzleThemeSchema);
const drawings = z.array(
  z.strictObject({ title: z.string().trim().min(2).max(60), scene: z.string().trim().min(20).max(700) }),
);
/** What Claude writes is always complete. */
export const coverPlanSchema = z.strictObject(coverText).refine(fitsTitleLimit, titleLimit);
/** For word searches and crosswords. */
export const themedPlanSchema = z.strictObject({ ...coverText, puzzleThemes }).refine(fitsTitleLimit, titleLimit);
export const scenesSchema = z.strictObject({ drawings });
export const coloringPlanSchema = z.strictObject({ ...coverText, drawings }).refine(fitsTitleLimit, titleLimit);

/** The words on the cover, one theme per word search or crossword and one scene per drawing. */
export const bookPlanSchema = z
  .strictObject({ ...coverText, puzzleThemes: puzzleThemes.default([]), drawings: drawings.default([]) })
  .refine(fitsTitleLimit, titleLimit);
export type BookPlan = z.infer<typeof bookPlanSchema>;
export type PuzzleTheme = BookPlan['puzzleThemes'][number];
export type Drawing = BookPlan['drawings'][number];

export const puzzleWordsSchema = z.array(z.strictObject({ title: z.string(), words: z.array(z.string()) }));
export type PuzzleWords = z.infer<typeof puzzleWordsSchema>[number];

export const puzzleCluesSchema = z.array(
  z.strictObject({ title: z.string(), clues: z.array(z.strictObject({ answer: z.string(), clue: z.string() })) }),
);
export type PuzzleClues = z.infer<typeof puzzleCluesSchema>[number];

/** The hidden text of one cryptogram, with a hint above it. */
export const puzzleTextSchema = z.strictObject({ title: z.string().trim().min(2).max(32), text: z.string() });
export type PuzzleText = z.infer<typeof puzzleTextSchema>;
