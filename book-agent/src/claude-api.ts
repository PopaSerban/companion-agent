import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import type { Connection, ModelChoice } from './claude.ts';

/** Dollars per million tokens, from platform.claude.com on December 29, 2026. */
const API_MODELS: Record<ModelChoice['model'], { id: string; input: number; output: number }> = {
  haiku: { id: 'claude-haiku-5-5', input: 0.1, output: 0.5 },
  sonnet: { id: 'claude-sonnet-5-6', input: 2, output: 10 },
  opus: { id: 'claude-opus-5-6', input: 4, output: 20 },
};
/** Thinking counts too. */
const MAX_TOKENS = 32_000;

/** Reaches Claude with an API key, for work that a personal plan may not do. */
export function connectClaudeApi(client: Anthropic, signal?: AbortSignal): Connection {
  return async ({ model, effort = 'medium' }, instructions, prompt, schema) => {
    const { id, input, output } = API_MODELS[model];
    const { type, schema: format } = zodOutputFormat(schema);
    const message = await client.messages.stream({
      model: id,
      max_tokens: MAX_TOKENS,
      system: instructions,
      messages: [{ role: 'user', content: prompt }],
      output_config: { effort, format: { type, schema: format } },
    }, { signal }).finalMessage();

    const text = message.content.map((block) => (block.type === 'text' ? block.text : '')).join('');
    const { input_tokens: inputTokens, output_tokens: outputTokens } = message.usage;
    return {
      answer: message.stop_reason === 'end_turn' ? JSON.parse(text) : undefined,
      model: message.model,
      inputTokens,
      outputTokens,
      costUsd: (inputTokens * input + outputTokens * output) / 1_000_000,
    };
  };
}

export const createClaudeClient = (apiKey: string) => new Anthropic({ apiKey });
