import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { after, before, beforeEach, test } from 'node:test';
import { createClient } from '@supabase/supabase-js';
import express from 'express';
import sharp from 'sharp';
import { requireUser } from '../src/auth/requireUser.ts';
import { errorHandler } from '../src/http/errors.ts';
import { createLogger, logRequests } from '../src/http/logging.ts';
import { ColoringPages, coloringPagesHandler, type Batch } from '../src/images/coloringPages.ts';
import { toPrintPage } from '../src/images/printPage.ts';
import { imageRoutes } from '../src/images/routes.ts';
import { imageEditHandler } from '../src/images/edits.ts';
import type { Job } from '../src/jobs/jobStore.ts';
import { Queue } from '../src/jobs/queue.ts';
import { FakeImages, FakeSupabase, FakeWriter, MemoryStorage, listen } from './support.ts';

const supabase = new FakeSupabase();
const logger = createLogger('silent');
const servers: Server[] = [];
let api: string;
let topUpProblem = 'NoAdmin';

before(async () => {
  const database = await listen(supabase.listener);
  const client = createClient(database.url, 'service', { auth: { persistSession: false } });
  const app = express();
  const queue = new Queue(client, () => Promise.reject(Object.assign(new Error(), { name: topUpProblem })));
  app.use(logRequests(logger), express.json(), requireUser(client), imageRoutes(queue, new FakeImages()), errorHandler);
  const server = await listen(app);
  servers.push(database.server, server.server);
  api = server.url;
});
beforeEach(() => { supabase.requests = []; });
after(() => servers.forEach((server) => server.close()));

const request = ColoringPages.parse({ description: 'pets', folder: 'My Pets!', count: 3, category: 0 });
const job: Job = { id: 'job', owner_id: 'ana', kind: 'coloring_pages', request, credits_reserved: 3, attempts: 1 };
const { signal } = new AbortController();

async function order(headers: Record<string, string> = {}, body: object = { description: 'pets', count: 3, category: 0 }) {
  const response = await fetch(`${api}/api/images/generate-batch`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${supabase.tokens.ana}`, ...headers },
    body: JSON.stringify(body),
  });
  return { status: response.status, body: (await response.json()) as any };
}
const starting = (answer: [number, unknown]) => { supabase.answers['/rest/v1/rpc/start_job'] = answer; };

test('a batch costs only the pages that worked, and lands in the folder of its owner', async () => {
  const storage = new MemoryStorage();
  const batches: Batch[] = [];
  const remember = async (batch: Batch) => { batches.push(batch); throw new Error('history is down'); };
  const images = new FakeImages();
  const { result, creditsUsed } = await coloringPagesHandler(new FakeWriter(), images, storage, remember, logger)(job, signal);

  assert.equal(creditsUsed, 2);
  assert.equal((result as { failed: number }).failed, 1);
  assert.deepEqual([...storage.files.values()].map(({ filePath }) => filePath).sort(), ['/u_ana/batch/my_pets/page_1.png', '/u_ana/batch/my_pets/page_3.png']);
  assert.deepEqual(batches[0]?.scenes, ['a cat', 'a bird']);
  assert.match(images.orders[0]!.endpoint, /gpt-image/, 'bold shapes for young children');
});

test('a batch without any page fails, so all credits come back', async () => {
  const writer = new FakeWriter();
  writer.scenes = ['broken'];
  await assert.rejects(coloringPagesHandler(writer, new FakeImages(), new MemoryStorage(), async () => {}, logger)(job, signal), /could not draw/);
});

test('the largest batch fits in the database, so its credits are never given back by mistake', async () => {
  const folder = 'f'.repeat(60);
  assert.equal(ColoringPages.safeParse({ ...request, folder: `${folder}f` }).success, false);

  const uuid = '00000000-0000-4000-8000-000000000001';
  const storage = new MemoryStorage();
  storage.upload = async (path, name) => ({ fileId: 'i'.repeat(24), url: `https://ik.imagekit.io/account${path}/${name}_123456789`, thumbnailUrl: 't'.repeat(300) });
  const writer = new FakeWriter();
  writer.scenes = Array.from({ length: 100 }, (_, page) => `scene ${page}`);
  const images = new FakeImages();
  const handler = coloringPagesHandler(writer, images, storage, async () => {}, logger);
  const { result } = await handler({ ...job, owner_id: uuid, request: { ...request, folder, count: 100, category: 2 } }, signal);
  assert.ok(JSON.stringify(result).length < 32_000);
  assert.match(images.orders[0]!.endpoint, /nano-banana/, 'fine detail for adults');
});

test('a page is ready to print: full size, black lines, transparent paper', async () => {
  const paper = { create: { width: 1024, height: 1536, channels: 3 as const, background: '#fff' } };
  const line = await sharp({ create: { width: 200, height: 200, channels: 3, background: '#000' } }).png().toBuffer();
  const page = sharp(await toPrintPage(await sharp(paper).composite([{ input: line, left: 0, top: 0 }]).png().toBuffer()));
  const { width, height, density } = await page.metadata();
  assert.deepEqual([width, height, density], [2550, 3300, 300]);

  const { data } = await page.raw().toBuffer({ resolveWithObject: true });
  const alphaAt = (x: number, y: number) => data[(y * 2550 + x) * 4 + 3];
  assert.equal(alphaAt(300, 200), 255, 'line');
  assert.equal(alphaAt(100, 200), 0, 'margin');
  assert.equal(alphaAt(1275, 1650), 0, 'paper');
});

test('the web app gets its pictures when the job is done', async () => {
  const files = [{ fileId: 'f', url: 'https://images.example.com/1.png' }];
  starting([200, { id: 'job', status: 'succeeded', result: { folder: 'pets', failed: 1, files }, error: null }]);
  const { status, body } = await order({ 'Idempotency-Key': 'click-1' });
  assert.equal(status, 200);
  assert.equal(body.images[0].imagekit.upscaled.url, files[0]!.url);
  assert.deepEqual([body.generated, body.failed, body.total], [1, 1, 2]);

  const sent = supabase.requests.find(({ path }) => path === '/rest/v1/rpc/start_job')?.body;
  assert.deepEqual([sent.p_owner_id, sent.p_idempotency_key, sent.p_credits], ['ana', 'click-1', 3]);
});

test('a client can take the job and come back later', async () => {
  starting([200, { id: 'job', status: 'queued', result: null, error: null, request: { secret: true } }]);
  const { status, body } = await order({ Prefer: 'respond-async' });
  assert.equal(status, 202);
  assert.deepEqual(body, { id: 'job', status: 'queued', result: null, error: null });

  const id = '00000000-0000-4000-8000-000000000009';
  await fetch(`${api}/api/jobs/${id}`, { headers: { Authorization: `Bearer ${supabase.tokens.ana}` } });
  assert.match(supabase.requests.at(-1)!.query, /owner_id=eq\.ana/, 'only the jobs of the user');
});

test('problems are told plainly', async () => {
  starting([400, { message: 'Insufficient credits', code: 'P0001' }]);
  assert.equal((await order()).status, 402);

  starting([200, { id: 'job', status: 'failed', result: null, error: 'We could not draw any page.' }]);
  const failed = await order();
  assert.deepEqual([failed.status, failed.body.error], [422, 'We could not draw any page.']);
  assert.equal((await order({}, { description: 'pets', count: 101, category: 0 })).status, 400);
});

const pixel = () => sharp({ create: { width: 1, height: 1, channels: 3, background: '#fff' } }).png().toBuffer();

async function edit(fields: Record<string, string>, type = 'image/png', picture?: Uint8Array<ArrayBuffer>) {
  const body = new FormData();
  for (const [name, value] of Object.entries({ prompt: 'make it night', ...fields })) body.append(name, value);
  body.append('images', new Blob([picture ?? new Uint8Array(await pixel())], { type }), 'cat.png');
  const response = await fetch(`${api}/api/edit-image-pro`, { method: 'POST', body, headers: { Authorization: `Bearer ${supabase.tokens.ana}` } });
  return { status: response.status, body: (await response.json()) as any };
}

test('an edit costs more in 4K, and a switched off web search stays off', async () => {
  const file = { fileId: 'f', url: 'https://images.example.com/edited.jpg', thumbnailUrl: 'https://images.example.com/small.jpg' };
  starting([200, { id: 'job', status: 'succeeded', result: { fileName: 'edited.jpg', file }, error: null }]);
  const { status, body } = await edit({ resolution: '4K', enableWebSearch: 'false' });
  assert.equal(status, 200);
  assert.equal(body.imageKit[0].url, file.url);

  const sent = supabase.requests.find(({ path }) => path === '/rest/v1/rpc/start_job')?.body;
  assert.equal(sent.p_credits, 5);
  assert.equal(sent.p_request.enableWebSearch, false);
  assert.deepEqual(sent.p_request.imageUrls, ['https://fal.example.com/image/png']);
});

test('nothing is uploaded without credits or for a file that is no picture', async () => {
  assert.equal((await edit({}, 'text/html')).status, 400);
  assert.equal((await edit({}, 'image/png', new Uint8Array([1, 2, 3]))).status, 400);
  topUpProblem = 'InsufficientCreditsError';
  const { status } = await edit({});
  topUpProblem = 'NoAdmin';
  assert.equal(status, 402);
  assert.ok(!supabase.requests.some(({ path }) => path.endsWith('start_job')));
});

test('an edited picture lands in the gallery of its owner', async () => {
  const storage = new MemoryStorage();
  const images = new FakeImages();
  const editing = { prompt: 'make it night', resolution: '1K', outputFormat: 'webp', enableWebSearch: false, imageUrls: ['https://fal.example.com/a'] };
  const { creditsUsed } = await imageEditHandler(images, storage, async () => {}, logger)({ ...job, request: editing }, signal);
  assert.equal(creditsUsed, 3);
  assert.deepEqual([...storage.files.values()].map(({ filePath }) => filePath), ['/u_ana/edited.webp']);
  assert.deepEqual(images.orders[0]!.input.image_urls, editing.imageUrls);
});
