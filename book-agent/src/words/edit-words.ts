import { z } from 'zod';
import { puzzleThemeSchema, type PuzzleWords, type WordListBook } from '../book.ts';
import { tag, type AskClaude } from '../claude.ts';
import { toLetters } from './letters.ts';

const editsSchema = z.strictObject({
  weakWords: z.array(z.strictObject({ number: z.int(), words: z.array(z.string()), reason: z.string() })),
  repeatedThemes: z.array(z.strictObject({ number: z.int(), newTheme: puzzleThemeSchema, reason: z.string() })),
});

/** One change of the final editor. `index` counts from 0. */
export const editSchema = z.union([
  z.strictObject({ index: z.int(), reason: z.string(), removed: z.array(z.string()) }),
  z.strictObject({ index: z.int(), reason: z.string(), newTheme: puzzleThemeSchema }),
]);
export type Edit = z.infer<typeof editSchema>;

/** Reads the whole book once, for problems that no single list shows. */
export async function findEdits(
  { theme, audience }: Pick<WordListBook, 'theme' | 'audience'>,
  puzzles: readonly PuzzleWords[],
  instructions: string,
  ask: AskClaude,
): Promise<Edit[]> {
  const input = [
    tag('book_theme', theme),
    tag('audience', audience),
    ...puzzles.map(({ title, words }, index) =>
      `<puzzle number="${index + 1}">${tag('title', title)}${tag('words', words.join(', '))}</puzzle>`),
  ].join('\n');
  const { weakWords, repeatedThemes } = await ask({ role: 'edit', instructions, input, schema: editsSchema });

  const edits = new Map<number, Edit>();
  for (const { number, words, reason } of weakWords) {
    const weak = new Set(words.map(toLetters));
    const removed = puzzles[number - 1]?.words.filter((word) => weak.has(toLetters(word))) ?? [];
    if (removed.length > 0) edits.set(number, { index: number - 1, reason, removed });
  }
  // A new theme replaces the whole list, so it wins over single words.
  for (const { number, newTheme, reason } of repeatedThemes) {
    if (puzzles[number - 1]) edits.set(number, { index: number - 1, reason, newTheme });
  }
  return [...edits.values()].sort((a, b) => a.index - b.index);
}
