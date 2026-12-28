import { bookPlanSchema, coverTextSchema, type BookPlan, type BookSettings, type WordSearchBook } from '../book.ts';
import { tag, type AskClaude } from '../claude.ts';

/** The cover text and one theme per puzzle. */
export function planWordSearchBook(
  settings: WordSearchBook, largePrint: boolean, instructions: string, ask: AskClaude,
): Promise<BookPlan> {
  const schema = bookPlanSchema.refine(({ puzzleThemes }) => puzzleThemes.length === settings.puzzles, {
    message: `Return exactly ${settings.puzzles} puzzle themes.`,
  });
  return ask({ role: 'plan', instructions, input: describeBook(settings, largePrint), schema });
}

/** Sudoku and mazes need no words of their own, so only the cover text is written. */
export async function planCover(
  settings: BookSettings, largePrint: boolean, instructions: string, ask: AskClaude,
): Promise<BookPlan> {
  const input = [
    tag('kind_of_puzzle', settings.kind),
    tag('difficulty', settings.difficulty),
    describeBook(settings, largePrint),
  ].join('\n');
  return { ...(await ask({ role: 'plan', instructions, input, schema: coverTextSchema })), puzzleThemes: [] };
}

function describeBook({ theme, audience, puzzles }: BookSettings, largePrint: boolean): string {
  return [
    tag('theme', theme),
    tag('audience', audience),
    tag('number_of_puzzles', puzzles),
    tag('large_print', largePrint ? 'yes' : 'no'),
  ].join('\n');
}
