import assert from 'node:assert/strict';
import { test } from 'node:test';
import Anthropic from '@anthropic-ai/sdk';
import { z } from 'zod';
import { connectClaudeApi } from '../src/claude-api.ts';
import { createAskClaude } from '../src/claude.ts';

/** Streams one answer the way the API does. */
function streamOf(text: string, stopReason: string): Response {
  const events = [
    { type: 'message_start', message: { id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [], stop_reason: null, usage: { input_tokens: 1000, output_tokens: 1 } } },
    { type: 'content_block_start', index: 0, content_block: { type: 'text', text: '' } },
    { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text } },
    { type: 'content_block_stop', index: 0 },
    { type: 'message_delta', delta: { stop_reason: stopReason }, usage: { output_tokens: 2000 } },
    { type: 'message_stop' },
  ];
  const body = events.map((event) => `event: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`).join('');
  return new Response(body, { headers: { 'Content-Type': 'text/event-stream' } });
}

test('an API key uses the models of the level, counts the cost and asks again after a cut answer', async () => {
  const answers = [streamOf('{"words":["Oa', 'max_tokens'), streamOf('{"words":["Oak"]}', 'end_turn')];
  const requests: any[] = [];
  const client = new Anthropic({
    apiKey: 'none',
    fetch: async (_url, init) => {
      requests.push(JSON.parse(String(init?.body)));
      return answers.shift()!;
    },
  });
  const costs: number[] = [];
  const ask = createAskClaude(async ({ costUsd }) => void costs.push(costUsd), { level: 'smart', connection: connectClaudeApi(client) });

  const schema = z.strictObject({ words: z.array(z.string().max(14)) });
  assert.deepEqual(await ask({ role: 'write', instructions: 'Write.', input: 'Forest', schema }), { words: ['Oak'] });
  assert.equal(requests.length, 2);
  const { model, system, output_config: output } = requests[0];
  assert.deepEqual([model, system, output.effort, output.format.type], ['claude-haiku-5-5', 'Write.', 'medium', 'json_schema']);
  assert.deepEqual(costs, [0.0011, 0.0011]);
});
