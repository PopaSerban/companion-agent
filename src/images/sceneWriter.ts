import { z } from 'zod';
import type { TextModel } from '../text/textModel.ts';
import { scenesPrompt, themedScenesPrompt, type Audience } from './prompts.ts';

const Answer = z.object({ scenes: z.array(z.string()) });
const isUsable = (scene: string) => scene.length >= 5 && scene.length <= 600;
const TRIES = 2;

/** Can return fewer scenes than asked for. */
export async function writeScenes(text: TextModel, theme: string, count: number, audience: Audience, signal: AbortSignal): Promise<string[]> {
  for (let attempt = 1; ; attempt++) {
    try {
      const { scenes } = await text.ask({ instructions: scenesPrompt(audience, count), input: `Theme: ${theme}`, answer: Answer }, signal);
      const different = [...new Set(scenes.map((scene) => scene.trim()).filter(isUsable))].slice(0, count);
      if (different.length < count * 0.7) throw new Error(`Only ${different.length} of ${count} scenes`);
      return different;
    } catch (error) {
      if (attempt === TRIES || signal.aborted) throw error;
    }
  }
}

/** What one drawing of a set is about, for example the puzzle beside it. */
export type Theme = { title: string; words: string[] };
const ThemedAnswer = z.object({ scenes: z.array(z.object({ number: z.number(), scene: z.string() })) });

/** Always returns one scene for each theme, in the same order. */
export async function writeThemedScenes(text: TextModel, book: string, themes: Theme[], audience: Audience, signal: AbortSignal): Promise<string[]> {
  const scenes = new Map<number, string>();
  const numbered = themes.map(({ title, words }, index) => ({ number: index + 1, line: `${index + 1}. ${title}: ${words.join(', ')}` }));
  let problem: unknown;
  for (let attempt = 1; attempt <= TRIES && scenes.size < themes.length; attempt++) {
    const missing = numbered.filter(({ number }) => !scenes.has(number));
    const input = [`Theme of the book: ${book}`, 'Puzzles:', ...missing.map(({ line }) => line)].join('\n');
    try {
      const answer = await text.ask({ instructions: themedScenesPrompt(audience), input, answer: ThemedAnswer }, signal);
      for (const { number, scene } of answer.scenes) {
        if (missing.some((puzzle) => puzzle.number === number) && isUsable(scene.trim())) scenes.set(number, scene.trim());
      }
    } catch (error) {
      signal.throwIfAborted();
      problem = error;
    }
  }
  if (scenes.size === 0) throw problem ?? new Error('The text model wrote no scenes');
  return themes.map(({ title }, index) => scenes.get(index + 1) ?? `A scene about ${title}.`);
}
