import OpenAI from 'openai';
import { zodResponseFormat } from 'openai/helpers/zod';
import type { z } from 'zod';

export type Question<T> = { instructions: string; input: string; answer: z.ZodType<T> };

export interface TextModel {
  /** The answer always has the shape that was asked for. */
  ask<T>(question: Question<T>, signal?: AbortSignal): Promise<T>;
}

export class OpenAiTextModel implements TextModel {
  private readonly client: OpenAI;
  private readonly model: string;

  constructor(settings: { apiKey: string; model: string }) {
    this.client = new OpenAI({ apiKey: settings.apiKey });
    this.model = settings.model;
  }

  async ask<T>({ instructions, input, answer }: Question<T>, signal?: AbortSignal): Promise<T> {
    const response = await this.client.chat.completions.create(
      {
        model: this.model,
        reasoning_effort: 'low',
        response_format: zodResponseFormat(answer, 'answer'),
        messages: [
          { role: 'system', content: instructions },
          { role: 'user', content: input },
        ],
      },
      { signal },
    );
    return answer.parse(JSON.parse(response.choices[0]?.message.content ?? ''));
  }
}
