import { bookPlanSchema, type BookPlan, type BookSettings } from '../book.ts';
import { tag, type AskClaude } from '../claude.ts';

export async function planBook(
  settings: BookSettings,
  largePrint: boolean,
  instructions: string,
  ask: AskClaude,
): Promise<BookPlan> {
  const schema = bookPlanSchema.refine(({ puzzleThemes }) => puzzleThemes.length === settings.puzzles, {
    message: `Return exactly ${settings.puzzles} puzzle themes.`,
  });
  const input = [
    tag('theme', settings.theme),
    tag('audience', settings.audience),
    tag('number_of_puzzles', settings.puzzles),
    tag('large_print', largePrint ? 'yes' : 'no'),
  ].join('\n');
  return ask({ role: 'plan', instructions, input, schema });
}
