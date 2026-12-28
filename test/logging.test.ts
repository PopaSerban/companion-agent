import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ApiError } from '@fal-ai/client';
import express from 'express';
import { errorHandler } from '../src/http/errors.ts';
import { createLogger, logRequests } from '../src/http/logging.ts';
import { listen } from './support.ts';

test('the log tells what went wrong, without what the user wrote', async () => {
  const lines: string[] = [];
  const logger = createLogger('info', { write: (line) => void lines.push(line) });
  const refused = new ApiError({ message: 'Unprocessable', status: 422, body: { detail: [{ input: 'my secret book' }] }, requestId: 'fal-1' });
  logger.warn({ err: refused }, 'could not draw a page');

  const app = express();
  app.use(logRequests(logger), () => { throw refused; }, errorHandler);
  const { server, url } = await listen(app);
  await fetch(url);
  server.close();

  assert.match(lines[0]!, /"status":422,"requestId":"fal-1"/);
  assert.ok(lines.length >= 2);
  assert.doesNotMatch(lines.join(), /my secret book/);
});
