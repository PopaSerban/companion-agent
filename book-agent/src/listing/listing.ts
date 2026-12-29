import { z } from 'zod';
import { WRONG_GUESSES } from '../puzzles/hangman.ts';
import { DOT_LEVELS } from '../puzzles/dot-levels.ts';
import { facingDrawingCount } from '../pdf/layout.ts';
import type { BookSettings, TitleText } from '../book.ts';

const text = (min: number, max: number) => z.string().trim().min(min).max(max);

/** What Claude writes for the book's page on Amazon. Plain text: code adds the HTML. */
export const listingSchema = z.strictObject({
  /** The bold first line, the part people see before "Read more". */
  opening: text(20, 200),
  paragraphs: z.array(text(40, 700)).min(1).max(3),
  features: z.array(text(5, 140)).min(3).max(6),
  keywords: z.array(text(3, 100)),
});
export type Listing = z.infer<typeof listingSchema>;

/** Uses only tags that KDP allows. */
export function descriptionHtml({ opening, paragraphs, features }: Listing): string {
  return [
    `<p><b>${escapeHtml(opening)}</b></p>`,
    ...paragraphs.map((paragraph) => `<p>${escapeHtml(paragraph)}</p>`),
    `<ul>${features.map((feature) => `<li>${escapeHtml(feature)}</li>`).join('')}</ul>`,
  ].join('\n');
}

/** The facts a buyer may read in the listing. Any other number in it would be a mistake. */
export function bookFacts(settings: BookSettings, pageCount: number, largePrint: boolean): Record<string, string | number> {
  const { trim, paper } = settings;
  const common = { pages: pageCount, page_size_in_inches: trim.replace('x', ' x '), paper, large_print: largePrint ? 'yes' : 'no' };
  if (settings.kind === 'coloring') {
    return { drawings: settings.drawings, detail: settings.detail, back_of_each_drawing: 'empty', ...common };
  }
  const drawings = facingDrawingCount(settings);
  const coloring: Record<string, string | number> = drawings > 0 ? { drawings_to_color: drawings, drawings_are: 'beside the puzzles, each with a puzzle printed on its back' } : {};
  const puzzles = { puzzles: settings.puzzles, difficulty: settings.difficulty, solutions: 'at the back', ...coloring, ...common };
  if (settings.kind === 'connect-dots') {
    // Listings like to say "start at dot 1", and only known numbers are allowed.
    return { animals: 'all kinds, chosen at random, so promise no group of them', first_dot: 1, most_dots_in_a_picture: DOT_LEVELS[settings.difficulty].maxDots, ...puzzles };
  }
  if (settings.kind === 'hangman') {
    const words = { words_on_a_page: settings.wordsPerPuzzle, words_in_the_book: settings.wordsPerPuzzle * settings.puzzles };
    return { players: 2, wrong_guesses_allowed: WRONG_GUESSES, ...words, ...puzzles };
  }
  if (settings.kind === 'word-scramble' || settings.kind === 'missing-vowels') return { words_per_puzzle: settings.wordsPerPuzzle, ...puzzles };
  if (settings.kind !== 'word-search' && settings.kind !== 'number-search' && settings.kind !== 'crossword') {
    return { ...puzzles, puzzles_on_a_page: settings.puzzlesPerPage ?? 1 };
  }
  const grid = `${settings.kind === 'crossword' ? 'up to ' : ''}${settings.gridSize} x ${settings.gridSize}`;
  const entries = settings.kind === 'number-search' ? 'numbers_per_puzzle' : 'words_per_puzzle';
  const facts = { [entries]: settings.wordsPerPuzzle, grid, ...puzzles };
  return settings.kind !== 'crossword' && settings.shape ? { ...facts, grid_shape: settings.shape } : facts;
}

/** Names to look for in KDP's category list. KDP publishes no full list, so these are not exact paths. */
export function categoryIdeas({ kind, audience }: Pick<BookSettings, 'kind' | 'audience'>): string[] {
  const own = {
    'word-search': ['Word Search', 'Word Games'],
    'number-search': ['Number Puzzles', 'Logic & Brain Teasers'],
    'word-scramble': ['Word Games', 'Anagrams & Word Scrambles'],
    'missing-vowels': ['Word Games', 'Puzzles'],
    hangman: ['Word Games', 'Activity Books'],
    crossword: ['Crossword Puzzles', 'Word Games'],
    'connect-dots': ['Dot to Dot', 'Activity Books'],
    cryptogram: ['Cryptograms', 'Word Games'],
    sudoku: ['Sudoku', 'Logic & Brain Teasers'],
    maze: ['Mazes', 'Logic & Brain Teasers'],
    coloring: ['Coloring Books', 'Drawing'],
  }[kind];
  return audience === 'kids' ? [...own, "Children's Activity Books"] : [...own, 'Puzzles & Games'];
}

export type ListedBook = { cover: TitleText; author: string; facts: Record<string, string | number> };

function escapeHtml(value: string): string {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}
