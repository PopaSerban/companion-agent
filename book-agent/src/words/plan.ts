import { z } from 'zod';
import {
  coloringPlanSchema, coverPlanSchema, puzzleThemeSchema, themedPlanSchema, type BookPlan, type ColoringBook, type CrosswordBook, type PuzzleBook,
  type PuzzleTheme, type WordListBook,
} from '../book.ts';
import { tag, type AskClaude } from '../claude.ts';

/** The cover text and one theme per puzzle. */
export async function planThemedBook(
  settings: WordListBook | CrosswordBook, largePrint: boolean, instructions: string, ask: AskClaude,
): Promise<BookPlan> {
  const schema = themedPlanSchema.refine(({ puzzleThemes }) => puzzleThemes.length === settings.puzzles, {
    message: `Return exactly ${settings.puzzles} puzzle themes.`,
  });
  const input = [tag('kind_of_puzzle', settings.kind), describePuzzles(settings, largePrint)].join('\n');
  return { ...(await ask({ role: 'plan', instructions, input, schema })), drawings: [] };
}

const widerThemesSchema = z.strictObject({
  themes: z.array(puzzleThemeSchema.extend({ number: z.int() })),
});

/** New themes for puzzles that ran out of words, wide enough for the words they already have. */
export async function widenThemes(
  { theme, audience }: WordListBook,
  puzzles: readonly { number: number; theme: PuzzleTheme; words: readonly string[] }[],
  instructions: string,
  ask: AskClaude,
): Promise<Map<number, PuzzleTheme>> {
  const input = [
    tag('book_theme', theme),
    tag('audience', audience),
    ...puzzles.map((puzzle) => [
      `<puzzle number="${puzzle.number}">`,
      tag('title', puzzle.theme.title),
      tag('scope', puzzle.theme.scope),
      tag('words', puzzle.words.join(', ')),
      '</puzzle>',
    ].join('\n')),
  ].join('\n');
  const { themes } = await ask({ role: 'plan', instructions, input, schema: widerThemesSchema });
  return new Map(themes.map(({ number, ...wider }) => [number, wider]));
}

/** Sudoku and mazes need no words of their own, so only the cover text is written. */
export async function planCover(
  settings: PuzzleBook, largePrint: boolean, instructions: string, ask: AskClaude,
): Promise<BookPlan> {
  const input = [
    tag('kind_of_puzzle', settings.kind),
    tag('difficulty', settings.difficulty),
    describePuzzles(settings, largePrint),
  ].join('\n');
  return { ...(await ask({ role: 'plan', instructions, input, schema: coverPlanSchema })), puzzleThemes: [], drawings: [] };
}

/** The cover text and one scene per drawing. */
export async function planColoringBook(settings: ColoringBook, instructions: string, ask: AskClaude): Promise<BookPlan> {
  const schema = coloringPlanSchema.refine(({ drawings }) => drawings.length === settings.drawings, {
    message: `Return exactly ${settings.drawings} scenes.`,
  });
  const input = [
    tag('theme', settings.theme),
    tag('audience', settings.audience),
    tag('detail', settings.detail),
    tag('number_of_drawings', settings.drawings),
  ].join('\n');
  return { ...(await ask({ role: 'plan', instructions, input, schema })), puzzleThemes: [] };
}

function describePuzzles({ theme, audience, puzzles }: PuzzleBook, largePrint: boolean): string {
  return [
    tag('theme', theme),
    tag('audience', audience),
    tag('number_of_puzzles', puzzles),
    tag('large_print', largePrint ? 'yes' : 'no'),
  ].join('\n');
}
