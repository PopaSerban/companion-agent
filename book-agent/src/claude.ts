import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { tmpdir } from 'node:os';
import { z } from 'zod';
import type { Level } from './words/levels.ts';

type ModelChoice = { model: 'haiku' | 'sonnet' | 'opus' | 'fable'; effort?: 'low' | 'medium' | 'high' };

/** Which model does which kind of work. Aliases follow the newest release. */
export const MODELS = {
  plan: { model: 'opus', effort: 'high' },
  write: { model: 'sonnet', effort: 'medium' },
  /** A wrong clue spoils a puzzle, so this check needs a model that knows more. */
  factCheck: { model: 'sonnet', effort: 'medium' },
  review: { model: 'haiku' },
  /** The three readers of a word list. */
  themeCheck: { model: 'sonnet', effort: 'medium' },
  safetyCheck: { model: 'haiku' },
  edit: { model: 'sonnet', effort: 'medium' },
} as const satisfies Record<string, ModelChoice>;
export type Role = keyof typeof MODELS;

/** What each level changes. Expert is the choice above. */
const LEVEL_MODELS: Record<Level, Partial<Record<Role, ModelChoice>>> = {
  smart: {
    plan: { model: 'sonnet', effort: 'medium' }, write: { model: 'haiku' }, themeCheck: { model: 'haiku' }, edit: { model: 'haiku' },
  },
  expert: {},
  master: {
    plan: { model: 'fable', effort: 'high' }, write: { model: 'opus', effort: 'medium' },
    themeCheck: { model: 'opus', effort: 'medium' }, safetyCheck: { model: 'sonnet', effort: 'medium' },
    edit: { model: 'fable', effort: 'medium' },
  },
};

export type Request<T> = {
  role: Role;
  instructions: string;
  input: string;
  schema: z.ZodType<T>;
};

/** What a call used. Holds no prompt or answer text. */
export type CallRecord = {
  at: string;
  role: string;
  model: string;
  promptVersion: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
};

export type AskClaude = <T>(request: Request<T>) => Promise<T>;

export type AskOptions = {
  level?: Level | undefined;
  /** In dollars at API prices. `spentUsd` is what earlier runs already used. */
  limit?: { maxCostUsd: number; spentUsd: number } | undefined;
};

/** The work so far is saved. A higher limit continues it. */
export class SpendingLimitError extends Error {}

const TIMEOUT_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 2;

const resultSchema = z.object({
  is_error: z.boolean(),
  result: z.string().optional(),
  structured_output: z.unknown().optional(),
  total_cost_usd: z.number(),
  modelUsage: z.record(z.string(), z.unknown()),
  usage: z.object({
    input_tokens: z.number(),
    cache_creation_input_tokens: z.number(),
    cache_read_input_tokens: z.number(),
    output_tokens: z.number(),
  }),
});

/** Asks Claude through the Claude Code login and checks the answer against the schema. */
export function createAskClaude(record: (call: CallRecord) => Promise<void>, { level = 'expert', limit }: AskOptions = {}): AskClaude {
  const models: Record<Role, ModelChoice> = { ...MODELS, ...LEVEL_MODELS[level] };
  let spentUsd = limit?.spentUsd ?? 0;
  return async ({ role, instructions, input, schema }) => {
    let problems = '';
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
      const prompt = problems ? `${input}\n\nYour last answer had these problems. Fix them:\n${problems}` : input;
      if (limit && spentUsd >= limit.maxCostUsd) {
        throw new SpendingLimitError(
          `This book reached its limit of $${limit.maxCostUsd.toFixed(2)} at API prices. Finished puzzles are saved. ` +
            'To continue, build again with a higher --max-cost.',
        );
      }
      const response = await runClaude(models[role], instructions, prompt, schema);
      spentUsd += response.total_cost_usd;
      await record(describeCall(role, instructions, response));

      const answer = schema.safeParse(response.structured_output);
      if (answer.success) return answer.data;
      problems = z.prettifyError(answer.error);
    }
    throw new Error(`Claude's answer for the "${role}" step was not usable:\n${problems}`);
  };
}

/** Marks text as material inside a prompt. Escaping stops it from closing its own tag. */
export function tag(name: string, content: string | number): string {
  const escaped = String(content).replaceAll('&', '&amp;').replaceAll('<', '&lt;');
  return `<${name}>${escaped}</${name}>`;
}

async function runClaude(
  { model, effort }: ModelChoice, instructions: string, prompt: string, schema: z.ZodType,
): Promise<z.infer<typeof resultSchema>> {
  const { $schema: _, ...jsonSchema } = z.toJSONSchema(schema);
  const output = await run('claude', [
    '--print',
    '--model', model,
    ...(effort ? ['--effort', effort] : []),
    '--output-format', 'json',
    '--json-schema', JSON.stringify(jsonSchema),
    '--system-prompt', instructions,
    // The model only writes: no tools, no project settings, no connected servers.
    '--tools', '',
    '--setting-sources', '',
    '--strict-mcp-config',
    '--disable-slash-commands',
    '--no-session-persistence',
  ], prompt);

  const response = resultSchema.parse(JSON.parse(output));
  if (response.is_error) throw new Error(`Claude Code reported an error: ${response.result ?? 'no details'}`);
  return response;
}

function run(command: string, args: string[], input: string): Promise<string> {
  // With an API key in the environment, Claude Code would bill the API instead of the login.
  const { ANTHROPIC_API_KEY: _key, ANTHROPIC_AUTH_TOKEN: _token, ...env } = process.env;
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { cwd: tmpdir(), env, timeout: TIMEOUT_MS });
    let output = '';
    let errors = '';
    child.stdout.setEncoding('utf8').on('data', (chunk: string) => (output += chunk));
    child.stderr.setEncoding('utf8').on('data', (chunk: string) => (errors += chunk));
    child.on('error', (error) => reject(new Error(`Could not start Claude Code: ${error.message}`)));
    child.on('close', (code) => {
      if (code === 0) resolve(output);
      else reject(new Error(`Claude Code stopped with code ${code ?? 'timeout'}: ${(errors || output).slice(0, 500)}`));
    });
    child.stdin.on('error', () => {}); // The exit code above explains an early close.
    child.stdin.end(input);
  });
}

function describeCall(role: string, instructions: string, response: z.infer<typeof resultSchema>): CallRecord {
  const { usage } = response;
  return {
    at: new Date().toISOString(),
    role,
    model: Object.keys(response.modelUsage).join(', '),
    promptVersion: createHash('sha256').update(instructions).digest('hex').slice(0, 12),
    inputTokens: usage.input_tokens + usage.cache_creation_input_tokens + usage.cache_read_input_tokens,
    outputTokens: usage.output_tokens,
    costUsd: response.total_cost_usd,
  };
}
