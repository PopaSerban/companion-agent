import { z } from 'zod';
import type { TextModel } from '../text/textModel.ts';
import { scenesPrompt, type Audience } from './prompts.ts';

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
