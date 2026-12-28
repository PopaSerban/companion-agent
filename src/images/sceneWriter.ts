import OpenAI from 'openai';
import { zodResponseFormat } from 'openai/helpers/zod';
import { z } from 'zod';
import { scenesPrompt, type Audience } from './prompts.ts';

export interface SceneWriter {
  /** Can return fewer scenes than asked for. */
  write(theme: string, count: number, audience: Audience): Promise<string[]>;
}

const Answer = z.object({ scenes: z.array(z.string()) });
const isUsable = (scene: string) => scene.length >= 5 && scene.length <= 600;
const TRIES = 2;

export class OpenAiSceneWriter implements SceneWriter {
  private readonly client: OpenAI;
  private readonly model: string;

  constructor(settings: { apiKey: string; model: string }) {
    this.client = new OpenAI({ apiKey: settings.apiKey });
    this.model = settings.model;
  }

  async write(theme: string, count: number, audience: Audience): Promise<string[]> {
    for (let attempt = 1; ; attempt++) {
      try {
        const answer = await this.client.chat.completions.create({
          model: this.model,
          reasoning_effort: 'low',
          response_format: zodResponseFormat(Answer, 'scenes'),
          messages: [
            { role: 'system', content: scenesPrompt(audience, count) },
            { role: 'user', content: `Theme: ${theme}` },
          ],
        });
        const { scenes } = Answer.parse(JSON.parse(answer.choices[0]?.message.content ?? ''));
        const different = [...new Set(scenes.map((scene) => scene.trim()).filter(isUsable))].slice(0, count);
        if (different.length < count * 0.7) throw new Error(`Only ${different.length} of ${count} scenes`);
        return different;
      } catch (error) {
        if (attempt === TRIES) throw error;
      }
    }
  }
}
