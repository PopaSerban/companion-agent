import OpenAI from 'openai';
import { z } from 'zod';
import { drawingPrompt, ideasPrompt, type Audience } from './prompts.ts';

/** The AI models. Tests replace them, because every picture costs money. */
export interface Artist {
  /** Can return fewer ideas than asked for. */
  thinkOfPages(theme: string, count: number, audience: Audience): Promise<string[]>;
  draw(idea: string, audience: Audience): Promise<Buffer>;
}

const Ideas = z.object({ descriptions: z.array(z.string().trim().min(5).max(600)).min(1) });
const TRIES = 2;

export class OpenAiArtist implements Artist {
  private readonly client: OpenAI;
  private readonly textModel: string;
  private readonly imageModel: string;

  constructor(settings: { apiKey: string; textModel: string; imageModel: string }) {
    this.client = new OpenAI({ apiKey: settings.apiKey });
    this.textModel = settings.textModel;
    this.imageModel = settings.imageModel;
  }

  async thinkOfPages(theme: string, count: number, audience: Audience): Promise<string[]> {
    for (let attempt = 1; ; attempt++) {
      try {
        const answer = await this.client.chat.completions.create({
          model: this.textModel,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: ideasPrompt(audience, count) },
            { role: 'user', content: `Theme: ${theme}` },
          ],
        });
        const { descriptions } = Ideas.parse(JSON.parse(answer.choices[0]?.message.content ?? ''));
        const ideas = [...new Set(descriptions)].slice(0, count);
        if (ideas.length < count * 0.7) throw new Error(`Only ${ideas.length} of ${count} ideas`);
        return ideas;
      } catch (error) {
        if (attempt === TRIES) throw error;
      }
    }
  }

  async draw(idea: string, audience: Audience): Promise<Buffer> {
    const answer = await this.client.images.generate({
      model: this.imageModel,
      prompt: drawingPrompt(audience, idea),
      n: 1,
      size: '1024x1536',
    });
    const picture = answer.data?.[0]?.b64_json;
    if (!picture) throw new Error('OpenAI returned no picture');
    return Buffer.from(picture, 'base64');
  }
}
