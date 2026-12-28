import {
  coloringPlanSchema, coverTextSchema, wordSearchPlanSchema, type BookPlan, type ColoringBook, type PuzzleBook,
  type WordSearchBook,
} from '../book.ts';
import { tag, type AskClaude } from '../claude.ts';

/** The cover text and one theme per puzzle. */
export async function planWordSearchBook(
  settings: WordSearchBook, largePrint: boolean, instructions: string, ask: AskClaude,
): Promise<BookPlan> {
  const schema = wordSearchPlanSchema.refine(({ puzzleThemes }) => puzzleThemes.length === settings.puzzles, {
    message: `Return exactly ${settings.puzzles} puzzle themes.`,
  });
  return { ...(await ask({ role: 'plan', instructions, input: describePuzzles(settings, largePrint), schema })), drawings: [] };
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
  return { ...(await ask({ role: 'plan', instructions, input, schema: coverTextSchema })), puzzleThemes: [], drawings: [] };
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
